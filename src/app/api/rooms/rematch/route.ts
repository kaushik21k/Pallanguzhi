import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { readAuthCookie, resolveSeat, sanitizeRoom, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { emptyGame } from "@/lib/game/engine";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({ code: z.string().trim().toUpperCase() });

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = checkRateLimit(req, "rematch", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code } = await body(req, schema);
    const auth = await readAuthCookie();
    const db = serviceDb();

    const { data, error } = await db.from("rooms").select("*").eq("code", code).single();
    if (error || !data) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const room = data as RoomRow & { rematch_host?: boolean; rematch_guest?: boolean };
    const seat = resolveSeat(room, auth);
    if (seat === null) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (room.status !== "finished") {
      return NextResponse.json({ error: "Finish the game before asking for a rematch." }, { status: 400 });
    }

    const hostAgreed = seat === 0 ? true : Boolean(room.rematch_host);
    const guestAgreed = seat === 1 ? true : Boolean(room.rematch_guest);

    if (hostAgreed && guestAgreed) {
      const fresh = emptyGame([
        { id: room.host_id, name: room.host_name },
        room.guest_id && room.guest_name ? { id: room.guest_id, name: room.guest_name } : null,
      ]);
      fresh.status = "playing";

      const { data: updated, error: u } = await db
        .from("rooms")
        .update({
          status: "playing",
          game_state: fresh,
          rematch_host: false,
          rematch_guest: false,
          version: room.version + 1,
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        })
        .eq("id", room.id)
        .select("*")
        .single();

      if (u) throw u;
      return NextResponse.json({ room: sanitizeRoom(updated as RoomRow, seat), rematchReady: true });
    }

    const { data: updated, error: u } = await db
      .from("rooms")
      .update({
        rematch_host: hostAgreed,
        rematch_guest: guestAgreed,
        version: room.version + 1,
      })
      .eq("id", room.id)
      .select("*")
      .single();

    if (u) throw u;
    return NextResponse.json({
      room: sanitizeRoom(updated as RoomRow, seat),
      rematchPending: true,
    });
  } catch (e) {
    return fail(e);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { AUTH_COOKIE, readAuthCookie, resolveSeat, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({ code: z.string().trim().toUpperCase() });

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "leave", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code } = await body(req, schema);
    const auth = await readAuthCookie();
    const db = serviceDb();

    const { data, error } = await db.from("rooms").select("*").eq("code", code).single();
    if (error || !data) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const room = data as RoomRow;
    const seat = resolveSeat(room, auth);
    if (seat === null) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const verifiedPlayerId = seat === 0 ? room.host_id : room.guest_id;
    const { error: u } = await db
      .from("rooms")
      .update({
        status: "abandoned",
        expires_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", room.id)
      .neq("status", "finished");

    if (u) throw u;
    if (verifiedPlayerId) {
      await db.from("matchmaking_queue").delete().eq("player_id", verifiedPlayerId);
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.delete(AUTH_COOKIE);
    return res;
  } catch (e) {
    return fail(e);
  }
}

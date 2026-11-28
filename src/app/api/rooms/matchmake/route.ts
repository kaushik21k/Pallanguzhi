import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { generateToken, hashToken, sanitizeRoom, setAuthCookie, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({
  player: z.object({ name: z.string().trim().min(1).max(24) }),
});

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = checkRateLimit(req, "matchmake", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { player } = await body(req, schema);
    const db = serviceDb();
    const playerId = crypto.randomUUID();

    const { data, error } = await db.rpc("matchmaking_pair", {
      p_player: playerId,
      p_name: player.name,
    });
    if (error) throw error;

    if (data?.room) {
      const room = data.room as RoomRow;
      const token = generateToken();
      const tokenHash = hashToken(token);
      const seat: 0 | 1 = room.host_id === playerId ? 0 : 1;
      const hashCol = seat === 0 ? "host_token_hash" : "guest_token_hash";

      const { data: updated, error: uErr } = await db
        .from("rooms")
        .update({ [hashCol]: tokenHash })
        .eq("id", room.id)
        .select("*")
        .single();
      if (uErr) throw uErr;

      const res = NextResponse.json({ room: sanitizeRoom(updated as RoomRow, seat) });
      setAuthCookie(res, room.code, token);
      return res;
    }

    return NextResponse.json({ queued: true });
  } catch (e) {
    return fail(e);
  }
}

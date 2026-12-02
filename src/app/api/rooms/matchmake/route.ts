import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { hashToken, matchRoomToken, readMatchPlayerId, sanitizeRoom, setAuthCookie, setMatchPlayerCookie, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({
  player: z.object({ name: z.string().trim().min(1).max(24) }),
});

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "matchmake", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { player } = await body(req, schema);
    const db = serviceDb();
    const playerId = readMatchPlayerId(req) ?? crypto.randomUUID();

    // A queued player polls this endpoint too. Return a room created by another
    // poller before asking the queue to pair again, otherwise the first player
    // can be re-enqueued (or matched with their own browser).
    const { data: active, error: activeError } = await db
      .from("rooms")
      .select("*")
      .eq("visibility", "public")
      .eq("status", "playing")
      .or(`host_id.eq.${playerId},guest_id.eq.${playerId}`)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeError) throw activeError;

    let room: RoomRow | null = (active as RoomRow | null) ?? null;
    if (!room) {
      const { data, error } = await db.rpc("matchmaking_pair", {
        p_player: playerId,
        p_name: player.name,
      });
      if (error) throw error;
      room = data?.room ? (data.room as RoomRow) : null;
    }

    if (room) {
      const token = matchRoomToken(room.code, playerId);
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
      setMatchPlayerCookie(res, playerId);
      return res;
    }

    const res = NextResponse.json({ queued: true });
    setMatchPlayerCookie(res, playerId);
    return res;
  } catch (e) {
    return fail(e);
  }
}

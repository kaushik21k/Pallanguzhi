import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { readAuthCookie, resolveSeat, sanitizeRoom, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { applyMove, traceMove, type GameState } from "@/lib/game/engine";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({
  code: z.string().trim().toUpperCase(),
  pit: z.number().int().min(0).max(13),
  moveId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code, pit, moveId } = await body(req, schema);
    const auth = await readAuthCookie();
    const db = serviceDb();

    const [rl, roomResult] = await Promise.all([
      checkRateLimit(req, "move", 90),
      db
        .from("rooms")
        .select("*")
        .eq("code", code)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle(),
    ]);
    if (rl) return rl;
    const { data: roomData, error: rErr } = roomResult;

    if (rErr) throw rErr;
    if (!roomData) return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });

    const room = roomData as RoomRow;
    const seat = resolveSeat(room, auth);
    if (seat === null) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const verifiedPlayerId = seat === 0 ? room.host_id : room.guest_id;
    if (!verifiedPlayerId) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const currentState = room.game_state as GameState;
    const result = applyMove(currentState, seat, pit);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const events = traceMove(currentState, seat, pit);
    const nextState = {
      ...result.state,
      lastMove: result.state.lastMove ? { ...result.state.lastMove, events } : null,
    };

    const { data: r, error } = await db.rpc("save_pallanguzhi_move", {
      p_code: code,
      p_player: verifiedPlayerId,
      p_move: moveId,
      p_expected_version: room.version,
      p_next_state: nextState,
    });
    if (error) throw error;

    const updatedRoom: RoomRow = {
      ...room,
      status: nextState.status,
      game_state: nextState,
      version: r.version,
    };
    return NextResponse.json({
      ok: true,
      version: r.version,
      duplicate: r.duplicate,
      room: r.duplicate ? undefined : sanitizeRoom(updatedRoom, seat),
    });
  } catch (e) {
    return fail(e);
  }
}

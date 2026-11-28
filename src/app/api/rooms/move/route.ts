import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { readAuthCookie, resolveSeat, verifyCsrf, type RoomRow } from "@/lib/auth";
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
    const rl = checkRateLimit(req, "move", 90);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code, pit, moveId } = await body(req, schema);
    const auth = await readAuthCookie();
    const db = serviceDb();

    const { data: roomData, error: rErr } = await db
      .from("rooms")
      .select("*")
      .eq("code", code)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (rErr) throw rErr;
    if (!roomData) return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });

    const room = roomData as RoomRow;
    const seat = resolveSeat(room, auth);
    if (seat === null) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const verifiedPlayerId = seat === 0 ? room.host_id : room.guest_id;
    if (!verifiedPlayerId) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    // Check idempotency before running the engine so retried moves succeed cleanly.
    const { data: prior } = await db
      .from("move_receipts")
      .select("version")
      .eq("room_id", room.id)
      .eq("move_id", moveId)
      .maybeSingle();
    if (prior) {
      return NextResponse.json({ ok: true, version: prior.version, duplicate: true });
    }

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
    return NextResponse.json({ ok: true, version: r.version, duplicate: r.duplicate });
  } catch (e) {
    return fail(e);
  }
}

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
    const rl = await checkRateLimit(req, "rematch", 30);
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
    if (room.status !== "finished") {
      return NextResponse.json({ error: "Finish the game before asking for a rematch." }, { status: 400 });
    }

    const nextStarter: 0 | 1 = room.game_state?.roundStarter === 0 ? 1 : 0;
    const fresh = emptyGame([
      { id: room.host_id, name: room.host_name },
      room.guest_id && room.guest_name ? { id: room.guest_id, name: room.guest_name } : null,
    ]);
    fresh.status = "playing";
    fresh.roundStarter = nextStarter;
    fresh.turn = nextStarter;

    const { data: result, error: rpcError } = await db.rpc("request_pallanguzhi_rematch", {
      p_code: code,
      p_player: seat === 0 ? room.host_id : room.guest_id,
      p_fresh_state: fresh,
    });
    if (rpcError) {
      if (rpcError.message.includes("Room not found")) {
        return NextResponse.json({ error: "Room not found." }, { status: 404 });
      }
      if (rpcError.message.includes("not finished")) {
        return NextResponse.json({ error: "Finish the game before asking for a rematch." }, { status: 400 });
      }
      if (rpcError.message.includes("not in this room")) {
        return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
      }
      throw rpcError;
    }

    const payload = result as { room: RoomRow; rematchReady: boolean };
    return NextResponse.json({
      room: sanitizeRoom(payload.room, seat),
      ...(payload.rematchReady ? { rematchReady: true } : { rematchPending: true }),
    });
  } catch (e) {
    return fail(e);
  }
}

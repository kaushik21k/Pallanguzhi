import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { generateToken, hashToken, sanitizeRoom, setAuthCookie, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({
  code: z.string().trim().length(8).toUpperCase(),
  player: z.object({ name: z.string().trim().min(1).max(24) }),
});

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "join", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code, player } = await body(req, schema);
    const db = serviceDb();

    const { data: r, error } = await db
      .from("rooms")
      .select("*")
      .eq("code", code)
      .gt("expires_at", new Date().toISOString())
      .single();

    if (error || !r) return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });
    if (r.status !== "waiting" || r.guest_id) {
      return NextResponse.json({ error: "This room is already full." }, { status: 409 });
    }

    const guestId = crypto.randomUUID();
    const token = generateToken();
    const tokenHash = hashToken(token);
    const nextState = {
      ...r.game_state,
      status: "playing",
      players: [r.game_state.players[0], { id: guestId, name: player.name }],
    };

    const { data: updated, error: u } = await db
      .from("rooms")
      .update({
        status: "playing",
        guest_id: guestId,
        guest_name: player.name,
        guest_token_hash: tokenHash,
        heartbeat_guest: new Date().toISOString(),
        game_state: nextState,
        version: r.version + 1,
      })
      .eq("id", r.id)
      .is("guest_id", null)
      .select("*")
      .single();

    if (u || !updated) return NextResponse.json({ error: "This room is already full." }, { status: 409 });

    const res = NextResponse.json({ room: sanitizeRoom(updated as RoomRow, 1) });
    setAuthCookie(res, code, token);
    return res;
  } catch (e) {
    return fail(e);
  }
}

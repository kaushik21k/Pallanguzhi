import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { readMatchPlayerId, verifyCsrf } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

/** Cancels an active matchmaking queue entry for the signed guest cookie. */
export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "cancel", 30);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

    const playerId = readMatchPlayerId(req);
    if (playerId) {
      await serviceDb().from("matchmaking_queue").delete().eq("player_id", playerId);
    }

    return NextResponse.json({ ok: true, cancelled: true });
  } catch (e) {
    return fail(e);
  }
}

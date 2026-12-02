import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { generateToken, hashToken, sanitizeRoom, setAuthCookie, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { emptyGame } from "@/lib/game/engine";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({
  player: z.object({ name: z.string().trim().min(1).max(24) }),
});

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "create", 20);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { player } = await body(req, schema);
    const db = serviceDb();
    const hostId = crypto.randomUUID();
    const token = generateToken();
    const tokenHash = hashToken(token);
    const game = emptyGame([{ id: hostId, name: player.name }, null]);

    let created: RoomRow | null = null;
    let code = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      code = crypto.randomBytes(4).toString("hex").toUpperCase();
      const { data, error } = await db
        .from("rooms")
        .insert({
          code,
          visibility: "private",
          status: "waiting",
          game_state: game,
          host_id: hostId,
          host_name: player.name,
          host_token_hash: tokenHash,
          heartbeat_host: new Date().toISOString(),
        })
        .select("*")
        .single();

      if (!error && data) {
        created = data as RoomRow;
        break;
      }
      if (error && (error as { code?: string }).code !== "23505") {
        throw error;
      }
    }

    if (!created) throw new Error("Unable to allocate unique room code.");
    const res = NextResponse.json({ room: sanitizeRoom(created, 0) });
    setAuthCookie(res, code, token);
    return res;
  } catch (e) {
    return fail(e);
  }
}

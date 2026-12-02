import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { readAuthCookie, resolveSeat, verifyCsrf, type RoomRow } from "@/lib/auth";
import { checkMaintenance, checkRateLimit } from "@/lib/guard";
import { serviceDb } from "@/lib/supabase/admin";

const schema = z.object({ code: z.string().trim().toUpperCase() });

export async function POST(req: Request) {
  try {
    const maint = checkMaintenance(req);
    if (maint) return maint;
    const rl = await checkRateLimit(req, "heartbeat", 120);
    if (rl) return rl;
    if (!verifyCsrf(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const { code } = await body(req, schema);
    const auth = await readAuthCookie();
    const db = serviceDb();

    const { data, error } = await db
      .from("rooms")
      .select("*")
      .eq("code", code)
      .gt("expires_at", new Date().toISOString())
      .single();

    if (error || !data) return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });
    const room = data as RoomRow;
    const seat = resolveSeat(room, auth);
    if (seat === null) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const field = seat === 0 ? "heartbeat_host" : "heartbeat_guest";
    const { error: u } = await db
      .from("rooms")
      .update({ [field]: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", room.id);

    if (u) throw u;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

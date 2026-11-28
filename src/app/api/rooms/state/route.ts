import { NextResponse } from "next/server";
import { readAuthCookie, resolveSeat, sanitizeRoom, type RoomRow } from "@/lib/auth";
import { serviceDb } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  try {
    const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase();
    if (!code) return NextResponse.json({ error: "Room code is required." }, { status: 400 });

    const auth = await readAuthCookie();
    const { data, error } = await serviceDb()
      .from("rooms")
      .select("*")
      .eq("code", code)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });

    const room = data as RoomRow;
    const seat = resolveSeat(room, auth);
    if (seat === null) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    return NextResponse.json({ room: sanitizeRoom(room, seat) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to load room." }, { status: 400 });
  }
}

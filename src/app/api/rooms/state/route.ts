import { NextResponse } from "next/server";
import { readAuthCookie, resolveSeat, sanitizeRoom, type RoomRow } from "@/lib/auth";
import { serviceDb } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase();
    if (!code) return NextResponse.json({ error: "Room code is required." }, { status: 400 });
    if (!/^[A-Z0-9]{4,12}$/.test(code)) {
      return NextResponse.json({ error: "Room not found or expired." }, { status: 404 });
    }

    const auth = await readAuthCookie();
    if (!auth || auth.code !== code) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { data, error } = await serviceDb()
      .from("rooms")
      .select(
        "id,code,visibility,status,game_state,host_id,guest_id,host_name,guest_name,host_token_hash,guest_token_hash,heartbeat_host,heartbeat_guest,rematch_host,rematch_guest,version,expires_at"
      )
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

    return NextResponse.json(
      { room: sanitizeRoom(room, seat) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Unable to load room." },
      { status: 400 }
    );
  }
}

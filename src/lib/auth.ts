import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const AUTH_COOKIE = "pallanguzhi_auth";
export const MATCH_PLAYER_COOKIE = "pallanguzhi_match_player";

function matchSessionSecret(): string {
  const secret = process.env.GUEST_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Guest session signing secret is not configured.");
  return secret;
}

function signMatchPlayerId(id: string): string {
  return crypto.createHmac("sha256", matchSessionSecret()).update(id).digest("base64url");
}

export function signMatchPlayerSession(id: string): string {
  return `${id}.${signMatchPlayerId(id)}`;
}

export function readMatchPlayerId(req: Request): string | null {
  const raw = req.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${MATCH_PLAYER_COOKIE}=`))?.slice(MATCH_PLAYER_COOKIE.length + 1);
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const [id, signature, extra] = decoded.split(".");
  if (!id || !signature || extra || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const expected = signMatchPlayerId(id);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}

export function setMatchPlayerCookie(res: NextResponse, id: string): void {
  res.cookies.set(MATCH_PLAYER_COOKIE, signMatchPlayerSession(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function matchRoomToken(code: string, id: string): string {
  return crypto.createHmac("sha256", matchSessionSecret()).update(`room:${code.toUpperCase()}:${id}`).digest("base64url");
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function timingSafeEqualHex(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function setAuthCookie(res: NextResponse, code: string, token: string): void {
  res.cookies.set(AUTH_COOKIE, `${code.toUpperCase()}:${token}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function readAuthCookie(): Promise<{ code: string; token: string } | null> {
  const store = await cookies();
  const raw = store.get(AUTH_COOKIE)?.value;
  if (!raw) return null;
  const idx = raw.indexOf(":");
  if (idx <= 0) return null;
  const code = raw.slice(0, idx).toUpperCase();
  const token = raw.slice(idx + 1);
  if (!code || !token) return null;
  return { code, token };
}

/** CSRF check for state-changing POST requests. */
export function verifyCsrf(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin) return true; // Non-browser / same-origin server calls without Origin
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export type RoomRow = {
  id: string;
  code: string;
  visibility: string;
  status: string;
  game_state: {
    pits: number[];
    closed?: boolean[];
    captured: [number, number];
    players: [{ id?: string; name: string }, { id?: string; name: string } | null];
    turn: 0 | 1;
    moves: number;
    round?: number;
    roundStarter?: 0 | 1;
    status: string;
    winner: 0 | 1 | null;
    limitReached?: boolean;
    lastMove: unknown;
  };
  host_id: string;
  guest_id: string | null;
  host_name: string;
  guest_name: string | null;
  host_token_hash?: string | null;
  guest_token_hash?: string | null;
  heartbeat_host?: string | null;
  heartbeat_guest?: string | null;
  rematch_host?: boolean;
  rematch_guest?: boolean;
  version: number;
  expires_at: string;
};

export function resolveSeat(room: RoomRow, auth: { code: string; token: string } | null): 0 | 1 | null {
  if (!auth || auth.code !== room.code.toUpperCase()) return null;
  const h = hashToken(auth.token);
  if (timingSafeEqualHex(h, room.host_token_hash)) return 0;
  if (timingSafeEqualHex(h, room.guest_token_hash)) return 1;
  return null;
}

/** Strips all private IDs and token hashes before sending room data to the browser. */
export function sanitizeRoom(room: RoomRow, seat: 0 | 1) {
  const players = room.game_state?.players || [{ name: room.host_name }, room.guest_name ? { name: room.guest_name } : null];
  const oppBeat = seat === 0 ? room.heartbeat_guest : room.heartbeat_host;
  const oppLastSeenMs = oppBeat ? Math.max(0, Date.now() - Date.parse(oppBeat)) : null;
  const opponentOnline = oppLastSeenMs !== null && Number.isFinite(oppLastSeenMs) && oppLastSeenMs < 15_000;
  return {
    id: room.id,
    code: room.code,
    visibility: room.visibility,
    status: room.status,
    host_name: room.host_name,
    guest_name: room.guest_name,
    version: room.version,
    expires_at: room.expires_at,
    seat,
    opponent_online: opponentOnline,
    opponent_last_seen_ms: oppLastSeenMs,
    rematch_host: Boolean(room.rematch_host),
    rematch_guest: Boolean(room.rematch_guest),
    game_state: {
      ...room.game_state,
      players: [
        { name: players[0]?.name || room.host_name },
        players[1] ? { name: players[1].name } : null,
      ],
    },
  };
}

import { describe, it, expect } from "vitest";
import { generateToken, hashToken, matchRoomToken, readMatchPlayerId, resolveSeat, sanitizeRoom, signMatchPlayerSession, verifyCsrf, type RoomRow } from "../src/lib/auth";

function makeRoom(overrides: Partial<RoomRow> = {}): RoomRow {
  const hostToken = generateToken();
  const guestToken = generateToken();
  return {
    id: "room-1",
    code: "ABCD1234",
    visibility: "private",
    status: "playing",
    host_id: "secret-host-uuid",
    guest_id: "secret-guest-uuid",
    host_name: "Ada",
    guest_name: "Bea",
    host_token_hash: hashToken(hostToken),
    guest_token_hash: hashToken(guestToken),
    version: 1,
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    game_state: {
      pits: Array(14).fill(5),
      captured: [0, 0],
      players: [
        { id: "secret-host-uuid", name: "Ada" },
        { id: "secret-guest-uuid", name: "Bea" },
      ],
      turn: 0,
      moves: 0,
      status: "playing",
      winner: null,
      lastMove: null,
    },
    ...overrides,
  };
}

describe("Player Authentication & Sanitization", () => {
  it("rejects room code only (missing token), forged token, and another room's token", () => {
    const room = makeRoom();
    expect(resolveSeat(room, null)).toBeNull();
    expect(resolveSeat(room, { code: "ABCD1234", token: "" })).toBeNull();
    expect(resolveSeat(room, { code: "ABCD1234", token: "forged-token-123" })).toBeNull();

    const otherToken = generateToken();
    const otherRoom = makeRoom({ code: "WXYZ9999", host_token_hash: hashToken(otherToken) });
    expect(resolveSeat(room, { code: "WXYZ9999", token: otherToken })).toBeNull();
    expect(resolveSeat(otherRoom, { code: "WXYZ9999", token: otherToken })).toBe(0);
  });

  it("rejects legacy rooms without token hashes (old leaked IDs)", () => {
    const legacyRoom = makeRoom({ host_token_hash: null, guest_token_hash: null });
    expect(resolveSeat(legacyRoom, { code: "ABCD1234", token: "secret-host-uuid" })).toBeNull();
  });

  it("allows both host and guest to reconnect with their valid room tokens", () => {
    const hostToken = generateToken();
    const guestToken = generateToken();
    const room = makeRoom({
      host_token_hash: hashToken(hostToken),
      guest_token_hash: hashToken(guestToken),
    });

    expect(resolveSeat(room, { code: "ABCD1234", token: hostToken })).toBe(0);
    expect(resolveSeat(room, { code: "ABCD1234", token: guestToken })).toBe(1);
  });

  it("strips all private IDs and token hashes from sanitized room responses while exposing safe presence flags", () => {
    const room = makeRoom({
      heartbeat_host: new Date().toISOString(),
      heartbeat_guest: new Date(Date.now() - 40_000).toISOString(),
      rematch_host: true,
      rematch_guest: false,
    });
    const safe = sanitizeRoom(room, 0);
    const json = JSON.stringify(safe);
    expect(json).not.toContain("secret-host-uuid");
    expect(json).not.toContain("secret-guest-uuid");
    expect(json).not.toContain("host_token_hash");
    expect(json).not.toContain("guest_token_hash");
    expect(safe.seat).toBe(0);
    expect(safe.opponent_online).toBe(false);
    expect(safe.rematch_host).toBe(true);
    expect(safe.rematch_guest).toBe(false);

    const safeGuest = sanitizeRoom(room, 1);
    expect(safeGuest.opponent_online).toBe(true);
  });

  it("blocks cross-site POST requests via verifyCsrf", () => {
    const sameOrigin = new Request("https://example.com/api/rooms/move", {
      method: "POST",
      headers: { origin: "https://example.com", host: "example.com" },
    });
    const crossSite = new Request("https://example.com/api/rooms/move", {
      method: "POST",
      headers: { origin: "https://evil.com", host: "example.com" },
    });
    expect(verifyCsrf(sameOrigin)).toBe(true);
    expect(verifyCsrf(crossSite)).toBe(false);
  });

  it("accepts only signed stable matchmaking guest IDs", () => {
    process.env.GUEST_SESSION_SECRET = "test-only-guest-session-secret";
    const id = "45c5e31a-645c-49e2-bb38-12de0488a58d";
    const token = signMatchPlayerSession(id);
    const signature = token.split(".")[1];
    const cookie = `pallanguzhi_match_player=${encodeURIComponent(token)}`;
    expect(readMatchPlayerId(new Request("https://example.com", { headers: { cookie } }))).toBe(id);
    expect(readMatchPlayerId(new Request("https://example.com", { headers: { cookie: cookie.replace(signature, "forged") } }))).toBeNull();
    expect(signMatchPlayerSession(id)).toBe(token);
    expect(matchRoomToken("ABCD1234", id)).toBe(matchRoomToken("ABCD1234", id));
    expect(matchRoomToken("ABCD1234", id)).not.toBe(matchRoomToken("ABCD1234", "85c5e31a-645c-49e2-bb38-12de0488a58d"));
    expect(matchRoomToken("ABCD1234", "85c5e31a-645c-49e2-bb38-12de0488a58d")).not.toBe(token);
  });
});

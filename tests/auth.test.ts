import { describe, it, expect } from "vitest";
import { generateToken, hashToken, resolveSeat, sanitizeRoom, verifyCsrf, type RoomRow } from "../src/lib/auth";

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

  it("strips all private IDs and token hashes from sanitized room responses", () => {
    const room = makeRoom();
    const safe = sanitizeRoom(room, 0);
    const json = JSON.stringify(safe);
    expect(json).not.toContain("secret-host-uuid");
    expect(json).not.toContain("secret-guest-uuid");
    expect(json).not.toContain("host_token_hash");
    expect(json).not.toContain("guest_token_hash");
    expect(safe.seat).toBe(0);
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
});

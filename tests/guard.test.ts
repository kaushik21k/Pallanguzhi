import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  serviceDb: () => ({
    rpc: vi.fn()
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "db down" } }),
  }),
}));

import { checkRateLimit } from "../src/lib/guard";

describe("Rate-limit fail-closed behavior", () => {
  it("returns 503 on RPC null result or RPC error", async () => {
    const req = new Request("https://example.com/api/rooms/create", { method: "POST" });
    const r1 = await checkRateLimit(req, "create", 20);
    expect(r1?.status).toBe(503);

    const r2 = await checkRateLimit(req, "create", 20);
    expect(r2?.status).toBe(503);
  });
});

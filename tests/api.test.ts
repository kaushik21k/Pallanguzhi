import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fail } from "../src/lib/api";

afterEach(() => vi.restoreAllMocks());

describe("safe API error responses", () => {
  it("returns a generic server error and logs only structured, non-message metadata", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = fail(new Error("private room token leaked in database details"));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Service temporarily unavailable." });
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0][0]).toContain('"event":"api_request_failed"');
    expect(log.mock.calls[0][0]).not.toContain("private room token");
  });

  it("reports malformed JSON and schema input without exposing parser details", async () => {
    const schemaError = z.string().safeParse(42);
    expect(schemaError.success).toBe(false);
    if (!schemaError.success) {
      const response = fail(schemaError.error);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Invalid request." });
    }

    const malformed = fail(new SyntaxError("unexpected token at offset 18"));
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: "Invalid request." });
  });
});

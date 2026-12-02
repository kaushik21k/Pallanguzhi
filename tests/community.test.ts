import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, computeLevel, HERITAGE_LEADERBOARD, TOURNAMENTS } from "../src/lib/community";

describe("Community & Progression Helpers", () => {
  it("computes monotonic player levels from XP", () => {
    const l0 = computeLevel(0);
    const l1 = computeLevel(80);
    const l2 = computeLevel(320);
    expect(l0.level).toBe(1);
    expect(l1.level).toBe(2);
    expect(l2.level).toBe(3);
    expect(l0.current).toBeGreaterThanOrEqual(0);
    expect(l0.needed).toBeGreaterThan(0);
  });

  it("provides unique achievement IDs, leaderboard entries, and free tournaments", () => {
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    expect(ids.size).toBe(ACHIEVEMENTS.length);
    expect(HERITAGE_LEADERBOARD.length).toBeGreaterThanOrEqual(5);
    expect(
      TOURNAMENTS.every(
        (t) => t.status.toLowerCase().includes("free") || t.status.toLowerCase().includes("weekly")
      )
    ).toBe(true);
  });
});

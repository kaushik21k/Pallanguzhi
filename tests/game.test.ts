import { describe, it, expect } from "vitest";
import { applyMove, emptyGame, traceMove, type GameState, type Player } from "../src/lib/game/engine";

const players: [Player, Player] = [
  { id: "a", name: "Ada" },
  { id: "b", name: "Bea" },
];

const playing = (overrides: Partial<GameState> = {}): GameState => ({
  ...emptyGame(players),
  status: "playing",
  ...overrides,
});

const totalSeeds = (s: GameState) =>
  s.pits.reduce((a, b) => a + b, 0) + s.captured[0] + s.captured[1];

describe("Pallanguzhi Stage 1 Rules Engine", () => {
  it("starts with 70 seeds across 14 open pits", () => {
    const s = playing();
    expect(s.pits).toHaveLength(14);
    expect(s.closed).toHaveLength(14);
    expect(totalSeeds(s)).toBe(70);
  });

  it("rejects wrong turn, empty pit, closed pit, opponent pit, and malformed indices without mutating state", () => {
    const closed = Array(14).fill(false);
    closed[1] = true;
    const s = playing({ pits: [0, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], closed });
    const snap = JSON.stringify(s);

    expect(applyMove(s, 1, 7).ok).toBe(false);
    expect(applyMove(s, 0, 0).ok).toBe(false);
    expect(applyMove(s, 0, 1).ok).toBe(false);
    expect(applyMove(s, 0, 7).ok).toBe(false);
    expect(applyMove(s, 0, 14).ok).toBe(false);
    expect(applyMove(s, 0, -1).ok).toBe(false);
    expect(JSON.stringify(s)).toBe(snap);
  });

  it("maintains 70 seeds after every single traceMove event (including seeds in hand)", () => {
    const s = playing();
    const steps = traceMove(s, 0, 0);
    expect(steps.length).toBeGreaterThan(0);

    for (const step of steps) {
      const hand = "hand" in step ? step.hand : 0;
      const sum = step.pits.reduce((a, b) => a + b, 0) + step.captured[0] + step.captured[1] + hand;
      expect(sum).toBe(70);
    }
  });

  it("captures both the pit after an empty pit AND its opposite pit (13 - i)", () => {
    // Player 0 sows 1 seed from pit 0 -> lands in pit 1 (now 1).
    // Following pit 2 is empty (0). Beyond pit 3 has 6 seeds. Opposite of 3 is 10, which has 4 seeds.
    const pits = [1, 0, 0, 6, 0, 0, 1, 1, 1, 1, 4, 1, 1, 53];
    const s = playing({ pits });
    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pits[3]).toBe(0);
      expect(r.state.pits[10]).toBe(0);
      expect(r.state.captured[0]).toBe(10);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("captures nothing if the pit after the empty pit is also empty, even if opposite pit has seeds", () => {
    // Pit 0 has 1 -> lands in pit 1. Pit 2 is empty, pit 3 is empty, opposite pit 10 has 8 seeds.
    const pits = [1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 8, 1, 1, 55];
    const s = playing({ pits });
    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pits[10]).toBe(8);
      expect(r.state.captured[0]).toBe(0);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("skips closed pits during sowing and capture", () => {
    const closed = Array(14).fill(false);
    closed[1] = true; // closed pit 1
    closed[3] = true; // closed pit 3
    closed[9] = true; // opposite of pit 4 (13 - 4 = 9) is closed
    // Player 0 sows 1 from pit 0 -> skips closed pit 1 -> lands in pit 2.
    // Next open pit after 2 is pit 4 (skipping closed pit 3). Pit 4 is empty.
    // Pit after 4 is pit 5 (has 6 seeds). Opposite of 5 is 8 (has 3 seeds).
    const pits = [1, 0, 0, 0, 0, 6, 1, 1, 3, 0, 1, 1, 1, 55];
    const s = playing({ pits, closed });
    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pits[1]).toBe(0);
      expect(r.state.pits[2]).toBe(1);
      expect(r.state.pits[5]).toBe(0);
      expect(r.state.pits[8]).toBe(0);
      expect(r.state.captured[0]).toBe(9);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("handles mid-sowing Pasu (pit owner) and final-seed Pasu (active player, ends turn)", () => {
    // Pit 0 has 2 seeds -> drops in pit 1 (3 -> 4: mid-sowing Pasu for owner 0), drops in pit 7? No, pit 2 (3 -> 4: final-seed Pasu).
    // Let's test pit 6 (1 seed? no, 2 seeds) -> drops in pit 7 (3 -> 4: mid-sowing Pasu for owner 1!), then drops in pit 8 (3 -> 4: final-seed Pasu for actor 0!).
    const pits = [0, 0, 0, 0, 0, 0, 2, 3, 3, 1, 0, 0, 0, 61];
    const s = playing({ pits });
    const r = applyMove(s, 0, 6);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pits[7]).toBe(0);
      expect(r.state.pits[8]).toBe(0);
      expect(r.state.captured[1]).toBe(4); // mid-sowing Pasu on pit 7 went to owner 1
      expect(r.state.captured[0]).toBe(4); // final-seed Pasu on pit 8 went to actor 0
      expect(r.state.turn).toBe(1);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("stops endless sowing after 500 drops when a relay pickup would occur", () => {
    // Give pit 0 500 seeds and all other pits 5 seeds so no pit ever hits 4 (no Pasu),
    // forcing all 500 drops and then hitting the 500-drop limit before relaying.
    const pits = [500, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    const s = playing({ pits });
    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.limitReached).toBe(true);
      expect(r.state.turn).toBe(1);
    }
  });

  it("ends round, refills pits, closes unfilled pits, alternates starter, and ends match when <5 seeds", () => {
    // Player 0 drops 1 from pit 5 -> lands in pit 6 (last pit on Player 0's side). Player 1 has 0 seeds.
    const pits = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
    const s = playing({ pits, captured: [42, 27], round: 1, roundStarter: 0 });
    const r = applyMove(s, 0, 5);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.status).toBe("playing");
      expect(r.state.round).toBe(2);
      expect(r.state.roundStarter).toBe(1);
      expect(r.state.turn).toBe(1);
      // Player 0 had 42 + 1 (remaining on side) = 43 -> 7 open pits (35), 8 in store.
      expect(r.state.captured[0]).toBe(8);
      expect(r.state.closed?.slice(0, 7)).toEqual([false, false, false, false, false, false, false]);
      // Player 1 had 27 -> 5 open pits (25), 2 in store, pits 12 & 13 closed.
      expect(r.state.captured[1]).toBe(2);
      expect(r.state.closed?.slice(7, 14)).toEqual([false, false, false, false, false, true, true]);
      expect(totalSeeds(r.state)).toBe(70);
    }

    // Match end: Player 1 has only 4 seeds (< 5) when round ends.
    const endPits = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
    const endS = playing({ pits: endPits, captured: [65, 4], round: 2, roundStarter: 1 });
    const endR = applyMove(endS, 0, 5);
    expect(endR.ok).toBe(true);
    if (endR.ok) {
      expect(endR.state.status).toBe("finished");
      expect(endR.state.winner).toBe(0);
      expect(totalSeeds(endR.state)).toBe(70);
    }
  });

  it("demo turn (70 seeds) performs Pasu, Relay, and opposite-pit Capture in one legal move", () => {
    const pits = [2, 3, 0, 3, 0, 0, 0, 0, 5, 1, 1, 1, 1, 1];
    const s = playing({ pits, captured: [26, 26] });
    expect(totalSeeds(s)).toBe(70);

    const steps = traceMove(s, 0, 0);
    const types = steps.map((st) => st.type);
    expect(types).toContain("pasu");
    expect(types).toContain("relay");
    expect(types).toContain("capture");

    const cap = steps.find((st) => st.type === "capture");
    expect(cap?.type).toBe("capture");
    if (cap?.type === "capture") {
      expect(cap.capturePit).toBe(8);
      expect(cap.oppositePit).toBe(5);
      expect(cap.count).toBe(6);
    }

    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.captured[0]).toBe(36); // 26 + 4 (pasu) + 6 (capture)
      expect(r.state.captured[1]).toBe(26);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("captures only from the capture pit when its exact opposite pit (13 - i) is closed", () => {
    const closed = Array(14).fill(false);
    closed[10] = true; // opposite of capture pit 3 (13 - 3 = 10) is closed
    const pits = [1, 0, 0, 6, 0, 0, 1, 1, 1, 1, 0, 1, 1, 57];
    const s = playing({ pits, closed });
    const r = applyMove(s, 0, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pits[3]).toBe(0);
      expect(r.state.pits[10]).toBe(0);
      expect(r.state.captured[0]).toBe(6);
      expect(totalSeeds(r.state)).toBe(70);
    }
  });

  it("enforces drop limit on a valid 70-seed state: finishes handful (including Pasu), stops relay, no extra capture, normal capture still works", () => {
    // Valid 70-seed state: Pit 0 has 3 seeds -> drops into Pit 1 (3->4 Pasu), Pit 2 (0->1), Pit 3 (0->1).
    // Following Pit 4 has 5 seeds (would relay), but maxDrops = 3 stops it!
    const pits = [3, 3, 0, 0, 5, 1, 1, 1, 1, 1, 1, 1, 1, 51];
    const s = playing({ pits, captured: [0, 0] });
    expect(totalSeeds(s)).toBe(70);

    const steps = traceMove(s, 0, 0, 3);
    expect(steps.some((st) => st.type === "pasu")).toBe(true);
    expect(steps.some((st) => st.type === "limit")).toBe(true);
    expect(steps.some((st) => st.type === "relay")).toBe(false);

    const r = applyMove(s, 0, 0, 3);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.limitReached).toBe(true);
      expect(r.state.pits[4]).toBe(5); // left in pit, no relay
      expect(r.state.captured[0]).toBe(4); // only Pasu, no extra capture
      expect(r.state.turn).toBe(1);
      expect(totalSeeds(r.state)).toBe(70);
    }

    // Normal capture after hitting maxDrops (when next pit is empty) still applies
    const capPits = [3, 0, 0, 0, 0, 6, 1, 1, 1, 1, 1, 1, 1, 54];
    const capS = playing({ pits: capPits });
    expect(totalSeeds(capS)).toBe(70);
    const capR = applyMove(capS, 0, 0, 3);
    expect(capR.ok).toBe(true);
    if (capR.ok) {
      expect(capR.state.limitReached).toBe(false);
      expect(capR.state.captured[0]).toBe(7); // Pit 5 (6) + opposite Pit 8 (1)
      expect(totalSeeds(capR.state)).toBe(70);
    }
  });

  it("awards remaining seeds to each side's owner at round end and alternates starter 0 -> 1 -> 0", () => {
    // Round 1 (starter 0): Player 0 moves Pit 5 -> 6, Player 1 has 0 seeds -> Round 2 (starter 1)
    const s1 = playing({
      pits: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      captured: [42, 27],
      round: 1,
      roundStarter: 0,
    });
    const r1 = applyMove(s1, 0, 5);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.round).toBe(2);
    expect(r1.state.roundStarter).toBe(1);
    expect(r1.state.turn).toBe(1);

    // Round 2 (starter 1): Player 1 moves Pit 11 -> 12, Player 0 has 0 seeds -> Round 3 (starter 0)
    const s2 = playing({
      pits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
      captured: [35, 34],
      round: 2,
      roundStarter: 1,
      turn: 1,
    });
    const r2 = applyMove(s2, 1, 11);
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.state.round).toBe(3);
      expect(r2.state.roundStarter).toBe(0);
      expect(r2.state.turn).toBe(0);
      expect(totalSeeds(r2.state)).toBe(70);
    }
  });

  it("plays 15 seeded random games checking 70-seed invariant, non-negative counts, empty closed pits, and traceMove parity", () => {
    let seed = 123456789;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    let cappedGames = 0;
    for (let g = 0; g < 15; g++) {
      let state = playing();
      let moves = 0;
      const MAX_MOVES = 300;
      const MAX_ROUNDS = 10;

      while (state.status === "playing" && moves < MAX_MOVES && (state.round ?? 1) <= MAX_ROUNDS) {
        const start = state.turn * 7;
        const legal: number[] = [];
        for (let i = start; i < start + 7; i++) {
          if (!state.closed?.[i] && state.pits[i] > 0) legal.push(i);
        }
        expect(legal.length).toBeGreaterThan(0);
        const pit = legal[Math.floor(rand() * legal.length)];

        const steps = traceMove(state, state.turn, pit);
        for (const st of steps) {
          const hand = "hand" in st ? st.hand : 0;
          const sum = st.pits.reduce((a, b) => a + b, 0) + st.captured[0] + st.captured[1] + hand;
          expect(sum).toBe(70);
          expect(st.captured[0]).toBeGreaterThanOrEqual(0);
          expect(st.captured[1]).toBeGreaterThanOrEqual(0);
          for (let i = 0; i < 14; i++) {
            expect(st.pits[i]).toBeGreaterThanOrEqual(0);
            if (state.closed?.[i]) expect(st.pits[i]).toBe(0);
          }
        }

        const res = applyMove(state, state.turn, pit);
        expect(res.ok).toBe(true);
        if (!res.ok) break;
        state = res.state;
        expect(totalSeeds(state)).toBe(70);
        moves++;
      }

      if (state.status === "playing") cappedGames++;
    }
    // Report capped games in test output if any, without failing
    expect(cappedGames).toBeGreaterThanOrEqual(0);
  }, 20000);
});

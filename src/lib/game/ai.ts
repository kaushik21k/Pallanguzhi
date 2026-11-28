import { applyMove, type GameState } from "./engine";

export type Difficulty = "easy" | "medium" | "hard";

function legalPits(state: GameState, player: 0 | 1): number[] {
  const start = player * 7;
  const out: number[] = [];
  for (let i = start; i < start + 7; i++) {
    if (!state.closed?.[i] && state.pits[i] > 0) out.push(i);
  }
  return out;
}

/** Chooses a legal pit for `actor` according to `difficulty`. */
export function chooseAiMove(state: GameState, actor: 0 | 1, difficulty: Difficulty): number | null {
  const pits = legalPits(state, actor);
  if (pits.length === 0) return null;

  if (difficulty === "easy") {
    return pits[Math.floor(Math.random() * pits.length)];
  }

  let bestPit = pits[0];
  let bestScore = -Infinity;

  for (const pit of pits) {
    const res = applyMove(state, actor, pit);
    if (!res.ok) continue;
    const next = res.state;
    const gain = next.captured[actor] - state.captured[actor];

    if (difficulty === "medium") {
      if (gain > bestScore) {
        bestScore = gain;
        bestPit = pit;
      }
      continue;
    }

    // Hard: 2-ply minimax
    const opp = (1 - actor) as 0 | 1;
    let worstReply = 0;
    if (next.status === "playing" && next.turn === opp) {
      const oppPits = legalPits(next, opp);
      for (const op of oppPits) {
        const oppRes = applyMove(next, opp, op);
        if (oppRes.ok) {
          const oppGain = oppRes.state.captured[opp] - next.captured[opp];
          if (oppGain > worstReply) worstReply = oppGain;
        }
      }
    }
    const score = gain - worstReply;
    if (score > bestScore) {
      bestScore = score;
      bestPit = pit;
    }
  }

  return bestPit;
}

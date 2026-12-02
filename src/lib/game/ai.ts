import { applyMove, type GameState } from "./engine";

export type Difficulty = "easy" | "casual" | "medium" | "hard" | "expert";

function legalPits(state: GameState, player: 0 | 1): number[] {
  const start = player * 7;
  const out: number[] = [];
  for (let i = start; i < start + 7; i++) {
    if (!state.closed?.[i] && state.pits[i] > 0) out.push(i);
  }
  return out;
}

function evaluate(state: GameState, perspective: 0 | 1): number {
  const opponent = (1 - perspective) as 0 | 1;
  if (state.status === "finished") {
    if (state.winner === perspective) return 100_000 + state.captured[perspective];
    if (state.winner === opponent) return -100_000 - state.captured[opponent];
    return 0;
  }

  const ownStart = perspective * 7;
  const oppStart = opponent * 7;
  const ownBoard = state.pits.slice(ownStart, ownStart + 7).reduce((sum, seeds) => sum + seeds, 0);
  const oppBoard = state.pits.slice(oppStart, oppStart + 7).reduce((sum, seeds) => sum + seeds, 0);
  const ownMobility = legalPits(state, perspective).length;
  const oppMobility = legalPits(state, opponent).length;
  return (state.captured[perspective] - state.captured[opponent]) * 12 + (ownBoard - oppBoard) * 0.3 + (ownMobility - oppMobility) * 0.5;
}

function search(
  state: GameState,
  perspective: 0 | 1,
  depth: number,
  alpha: number,
  beta: number
): number {
  if (depth === 0 || state.status !== "playing") return evaluate(state, perspective);

  const actor = state.turn;
  const moves = legalPits(state, actor);
  if (moves.length === 0) return evaluate(state, perspective);
  const maximizing = actor === perspective;

  if (maximizing) {
    let value = -Infinity;
    for (const pit of moves) {
      const result = applyMove(state, actor, pit);
      if (!result.ok) continue;
      value = Math.max(value, search(result.state, perspective, depth - 1, alpha, beta));
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  }

  let value = Infinity;
  for (const pit of moves) {
    const result = applyMove(state, actor, pit);
    if (!result.ok) continue;
    value = Math.min(value, search(result.state, perspective, depth - 1, alpha, beta));
    beta = Math.min(beta, value);
    if (alpha >= beta) break;
  }
  return value;
}

const SEARCH_DEPTH: Record<Exclude<Difficulty, "easy">, number> = {
  casual: 1,
  medium: 2,
  hard: 3,
  expert: 4,
};

/** Chooses a legal pit for `actor`; expert levels use alpha-beta minimax. */
export function chooseAiMove(state: GameState, actor: 0 | 1, difficulty: Difficulty): number | null {
  const pits = legalPits(state, actor);
  if (pits.length === 0) return null;

  if (difficulty === "easy") return pits[Math.floor(Math.random() * pits.length)];

  const depth = SEARCH_DEPTH[difficulty];
  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const pit of pits) {
    const result = applyMove(state, actor, pit);
    if (!result.ok) continue;
    const score = search(result.state, actor, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [pit];
    } else if (score === bestScore) {
      bestMoves.push(pit);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? pits[0];
}

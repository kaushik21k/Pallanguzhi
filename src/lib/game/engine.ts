export const PITS_PER_PLAYER = 7;
export const STARTING_SEEDS = 5;
export const TOTAL_SEEDS = 70;
export const emptyGame = (players: [Player, Player | null]): GameState => ({
  pits: Array(14).fill(STARTING_SEEDS), captured: [0, 0], players, turn: 0,
  moves: 0, status: "waiting", winner: null, lastMove: null,
});

export interface Player { id: string; name: string }
export interface GameState {
  pits: number[]; captured: [number, number]; players: [Player, Player | null];
  turn: 0 | 1; moves: number; status: "waiting" | "playing" | "finished";
  winner: 0 | 1 | null; lastMove: { player: 0 | 1; pit: number; path: number[]; captured: number; pasu: number } | null;
}
export type MoveResult = { ok: true; state: GameState } | { ok: false; error: string };

export type MoveStep =
  | { type: "pickup"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "sow"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "pasu"; pit: number; owner: 0 | 1; count: number; pits: number[]; captured: [number, number] }
  | { type: "relay"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "capture"; emptyPit: number; capturePit: number; actor: 0 | 1; count: number; pits: number[]; captured: [number, number] };

/** Produces the step-by-step animation frames for a valid move from `current`. */
export function traceMove(current: GameState, actor: 0 | 1, pit: number): MoveStep[] {
  if (current.status !== "playing" || actor !== current.turn || current.pits[pit] <= 0) return [];
  const start = actor === 0 ? 0 : 7;
  if (pit < start || pit >= start + 7) return [];

  const pits = [...current.pits];
  const captured: [number, number] = [...current.captured];
  const frames: MoveStep[] = [];

  let hand = pits[pit];
  pits[pit] = 0;
  frames.push({ type: "pickup", pit, hand, pits: [...pits], captured: [...captured] });

  let cursor = pit;
  let steps = 0;
  while (steps++ < 2000) {
    cursor = (cursor + 1) % 14;
    pits[cursor]++;
    hand--;
    frames.push({ type: "sow", pit: cursor, hand, pits: [...pits], captured: [...captured] });

    if (hand > 0) continue;

    if (pits[cursor] === 4) {
      const owner: 0 | 1 = cursor < 7 ? 0 : 1;
      pits[cursor] = 0;
      captured[owner] += 4;
      frames.push({ type: "pasu", pit: cursor, owner, count: 4, pits: [...pits], captured: [...captured] });
      break;
    }

    const following = (cursor + 1) % 14;
    if (pits[following] > 0) {
      cursor = following;
      hand = pits[cursor];
      pits[cursor] = 0;
      frames.push({ type: "relay", pit: cursor, hand, pits: [...pits], captured: [...captured] });
      continue;
    }

    const beyond = (following + 1) % 14;
    if (pits[beyond] > 0) {
      const count = pits[beyond];
      pits[beyond] = 0;
      captured[actor] += count;
      frames.push({ type: "capture", emptyPit: following, capturePit: beyond, actor, count, pits: [...pits], captured: [...captured] });
    }
    break;
  }

  return frames;
}

/** Pure server-authoritative reducer for the documented Tamil five-seed variant.
 *  Board order is p0..p6 then p7..p13; each player's path travels anticlockwise.
 */
export function applyMove(current: GameState, actor: 0 | 1, pit: number): MoveResult {
  if (current.status !== "playing") return { ok: false, error: "This game is not accepting moves." };
  if (actor !== current.turn) return { ok: false, error: "It is the other player's turn." };
  if (!Number.isInteger(pit) || pit < 0 || pit > 13) return { ok: false, error: "Choose a valid pit." };
  const start = actor === 0 ? 0 : 7;
  if (pit < start || pit >= start + 7) return { ok: false, error: "Choose a pit on your side." };
  if (current.pits[pit] <= 0) return { ok: false, error: "That pit is empty." };
  const next: GameState = structuredClone(current);
  let hand = next.pits[pit]; next.pits[pit] = 0;
  let cursor = pit; const path: number[] = []; let steps = 0;
  while (steps++ < 2000) {
    cursor = (cursor + 1) % 14;
    next.pits[cursor]++; hand--; path.push(cursor);
    if (hand > 0) continue;
    // Four in any pit are collected immediately by the player who owns that pit.
    if (next.pits[cursor] === 4) {
      const owner: 0 | 1 = cursor < 7 ? 0 : 1;
      next.pits[cursor] = 0; next.captured[owner] += 4;
      next.lastMove = { player: actor, pit, path, captured: 0, pasu: 4 };
      break;
    }
    const following = (cursor + 1) % 14;
    // Relay: pick up the next pit when hand empties and it contains seeds.
    if (next.pits[following] > 0) { cursor = following; hand = next.pits[cursor]; next.pits[cursor] = 0; continue; }
    // Capture only when the next pit is empty; collect the pit immediately beyond it.
    const beyond = (following + 1) % 14;
    let captured = 0;
    if (next.pits[beyond] > 0) {
      captured = next.pits[beyond]; next.pits[beyond] = 0;
      next.captured[actor] += captured;
    }
    next.lastMove = { player: actor, pit, path, captured, pasu: 0 };
    break;
  }
  next.moves++;
  const hasPits = (player: 0 | 1) => next.pits.slice(player * 7, player * 7 + 7).some((n) => n > 0);
  // If the opponent cannot move, scoop their remaining row for the final score.
  if (!hasPits((1 - actor) as 0 | 1)) {
    const loser = (1 - actor) as 0 | 1;
    const remainder = next.pits.slice(loser * 7, loser * 7 + 7).reduce((a, b) => a + b, 0);
    next.pits.fill(0, loser * 7, loser * 7 + 7); next.captured[loser] += remainder;
    next.status = "finished";
    next.winner = next.captured[0] === next.captured[1] ? null : next.captured[0] > next.captured[1] ? 0 : 1;
  } else next.turn = (1 - actor) as 0 | 1;
  return { ok: true, state: next };
}

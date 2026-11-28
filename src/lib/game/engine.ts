export const PITS_PER_PLAYER = 7;
export const STARTING_SEEDS = 5;
export const TOTAL_SEEDS = 70;
export const MAX_DROPS_PER_TURN = 500;

export interface Player {
  id: string;
  name: string;
}

export interface GameState {
  pits: number[];
  closed?: boolean[];
  captured: [number, number];
  players: [Player, Player | null];
  turn: 0 | 1;
  moves: number;
  round?: number;
  roundStarter?: 0 | 1;
  status: "waiting" | "playing" | "finished";
  winner: 0 | 1 | null;
  limitReached?: boolean;
  lastMove: {
    player: 0 | 1;
    pit: number;
    path: number[];
    captured: number;
    pasu: number;
  } | null;
}

export type MoveResult = { ok: true; state: GameState } | { ok: false; error: string };

export type MoveStep =
  | { type: "pickup"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "sow"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "pasu"; pit: number; owner: 0 | 1; count: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "relay"; pit: number; hand: number; pits: number[]; captured: [number, number] }
  | { type: "capture"; emptyPit: number; capturePit: number; oppositePit: number | null; actor: 0 | 1; count: number; pits: number[]; captured: [number, number] }
  | { type: "limit"; pit: number; pits: number[]; captured: [number, number] };

export const emptyGame = (players: [Player, Player | null]): GameState => ({
  pits: Array(14).fill(STARTING_SEEDS),
  closed: Array(14).fill(false),
  captured: [0, 0],
  players,
  turn: 0,
  moves: 0,
  round: 1,
  roundStarter: 0,
  status: "waiting",
  winner: null,
  limitReached: false,
  lastMove: null,
});

function nextOpenPit(from: number, closed: boolean[]): number {
  let cursor = from;
  for (let i = 0; i < 14; i++) {
    cursor = (cursor + 1) % 14;
    if (!closed[cursor]) return cursor;
  }
  return (from + 1) % 14;
}

function hasLegalMove(pits: number[], closed: boolean[], player: 0 | 1): boolean {
  const start = player * 7;
  for (let i = start; i < start + 7; i++) {
    if (!closed[i] && pits[i] > 0) return true;
  }
  return false;
}

function executeTurn(
  current: GameState,
  actor: 0 | 1,
  pit: number,
  recordSteps: boolean,
  maxDrops = MAX_DROPS_PER_TURN
): { next: GameState; steps: MoveStep[] } {
  const closed = current.closed ? [...current.closed] : Array(14).fill(false);
  const pits = [...current.pits];
  const captured: [number, number] = [...current.captured];
  const steps: MoveStep[] = [];
  const path: number[] = [];

  let hand = pits[pit];
  pits[pit] = 0;
  if (recordSteps) steps.push({ type: "pickup", pit, hand, pits: [...pits], captured: [...captured] });

  let cursor = pit;
  let drops = 0;
  let totalCaptured = 0;
  let totalPasu = 0;
  let limitReached = false;

  while (true) {
    cursor = nextOpenPit(cursor, closed);
    pits[cursor]++;
    hand--;
    drops++;
    path.push(cursor);
    if (recordSteps) steps.push({ type: "sow", pit: cursor, hand, pits: [...pits], captured: [...captured] });

    if (pits[cursor] === 4) {
      if (hand === 0) {
        // Final-seed Pasu: active player captures and turn ends.
        pits[cursor] = 0;
        captured[actor] += 4;
        totalPasu += 4;
        if (recordSteps) steps.push({ type: "pasu", pit: cursor, owner: actor, count: 4, hand: 0, pits: [...pits], captured: [...captured] });
        break;
      } else {
        // Mid-sowing Pasu: pit owner captures immediately, sowing continues.
        const owner: 0 | 1 = cursor < 7 ? 0 : 1;
        pits[cursor] = 0;
        captured[owner] += 4;
        totalPasu += 4;
        if (recordSteps) steps.push({ type: "pasu", pit: cursor, owner, count: 4, hand, pits: [...pits], captured: [...captured] });
        continue;
      }
    }

    if (hand > 0) continue;

    const following = nextOpenPit(cursor, closed);
    if (pits[following] > 0) {
      if (drops >= maxDrops) {
        limitReached = true;
        if (recordSteps) steps.push({ type: "limit", pit: following, pits: [...pits], captured: [...captured] });
        break;
      }
      cursor = following;
      hand = pits[cursor];
      pits[cursor] = 0;
      if (recordSteps) steps.push({ type: "relay", pit: cursor, hand, pits: [...pits], captured: [...captured] });
      continue;
    }

    // Next open pit is empty: check the open pit after it.
    const beyond = nextOpenPit(following, closed);
    if (pits[beyond] > 0) {
      let count = pits[beyond];
      pits[beyond] = 0;
      const opposite = 13 - beyond;
      let oppCaptured: number | null = null;
      if (!closed[opposite] && opposite !== beyond && pits[opposite] > 0) {
        count += pits[opposite];
        pits[opposite] = 0;
        oppCaptured = opposite;
      }
      captured[actor] += count;
      totalCaptured += count;
      if (recordSteps) {
        steps.push({
          type: "capture",
          emptyPit: following,
          capturePit: beyond,
          oppositePit: oppCaptured,
          actor,
          count,
          pits: [...pits],
          captured: [...captured],
        });
      }
    }
    break;
  }

  const next: GameState = {
    ...current,
    pits,
    closed,
    captured,
    moves: current.moves + 1,
    round: current.round ?? 1,
    roundStarter: current.roundStarter ?? 0,
    limitReached,
    lastMove: { player: actor, pit, path, captured: totalCaptured, pasu: totalPasu },
  };

  const nextPlayer = (1 - actor) as 0 | 1;
  if (!hasLegalMove(next.pits, closed, nextPlayer)) {
    // Round ends: remaining seeds go to the owner of their side.
    for (let i = 0; i < 7; i++) {
      next.captured[0] += next.pits[i];
      next.pits[i] = 0;
    }
    for (let i = 7; i < 14; i++) {
      next.captured[1] += next.pits[i];
      next.pits[i] = 0;
    }

    if (next.captured[0] < STARTING_SEEDS || next.captured[1] < STARTING_SEEDS) {
      next.status = "finished";
      next.winner = next.captured[0] === next.captured[1] ? null : next.captured[0] > next.captured[1] ? 0 : 1;
    } else {
      // Refill for next round and alternate starter.
      const nextStarter = (1 - (next.roundStarter ?? 0)) as 0 | 1;
      next.round = (next.round ?? 1) + 1;
      next.roundStarter = nextStarter;
      next.turn = nextStarter;

      for (const p of [0, 1] as const) {
        const openCount = Math.min(PITS_PER_PLAYER, Math.floor(next.captured[p] / STARTING_SEEDS));
        const base = p * 7;
        for (let i = 0; i < 7; i++) {
          if (i < openCount) {
            next.closed![base + i] = false;
            next.pits[base + i] = STARTING_SEEDS;
            next.captured[p] -= STARTING_SEEDS;
          } else {
            next.closed![base + i] = true;
            next.pits[base + i] = 0;
          }
        }
      }
    }
  } else {
    next.turn = nextPlayer;
  }

  return { next, steps };
}

/** Pure server-authoritative reducer for the traditional Tamil five-seed Pallanguzhi rules. */
export function applyMove(current: GameState, actor: 0 | 1, pit: number, maxDrops = MAX_DROPS_PER_TURN): MoveResult {
  if (current.status !== "playing") return { ok: false, error: "This game is not accepting moves." };
  if (actor !== current.turn) return { ok: false, error: "It is the other player's turn." };
  if (!Number.isInteger(pit) || pit < 0 || pit > 13) return { ok: false, error: "Choose a valid pit." };
  const start = actor === 0 ? 0 : 7;
  if (pit < start || pit >= start + 7) return { ok: false, error: "Choose a pit on your side." };
  if (current.closed?.[pit]) return { ok: false, error: "That pit is closed." };
  if (current.pits[pit] <= 0) return { ok: false, error: "That pit is empty." };

  const { next } = executeTurn(current, actor, pit, false, maxDrops);
  return { ok: true, state: next };
}

/** Produces the step-by-step animation frames for a valid move from `current`. */
export function traceMove(current: GameState, actor: 0 | 1, pit: number, maxDrops = MAX_DROPS_PER_TURN): MoveStep[] {
  if (current.status !== "playing" || actor !== current.turn) return [];
  const start = actor === 0 ? 0 : 7;
  if (pit < start || pit >= start + 7) return [];
  if (current.closed?.[pit] || current.pits[pit] <= 0) return [];
  return executeTurn(current, actor, pit, true, maxDrops).steps;
}

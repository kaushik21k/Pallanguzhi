import os from "node:os";
import { performance } from "node:perf_hooks";
import { chooseAiMove, type Difficulty } from "../src/lib/game/ai";
import { emptyGame, type Player } from "../src/lib/game/engine";

const players: [Player, Player] = [
  { id: "human", name: "Human" },
  { id: "robot", name: "Robot" },
];
const opening = { ...emptyGame(players), status: "playing" as const, turn: 1 as const };
const levels: Difficulty[] = ["easy", "casual", "medium", "hard", "expert"];
const iterations = Math.max(3, Number(process.env.AI_BENCH_ITERATIONS ?? 5));
const percentile = (samples: number[], p: number) => [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * p) - 1];

console.log(`AI opening-position latency · ${os.cpus()[0]?.model ?? "unknown CPU"} · Node ${process.version} · ${iterations} samples`);
for (const level of levels) {
  chooseAiMove(opening, 1, level); // JIT warm-up; excluded from measurements.
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    const move = chooseAiMove(opening, 1, level);
    samples.push(performance.now() - start);
    if (move === null || move < 7 || move > 13) throw new Error(`${level} produced an illegal move: ${move}`);
  }
  console.log(`${level}: median ${percentile(samples, 0.5).toFixed(2)} ms; p95 ${percentile(samples, 0.95).toFixed(2)} ms; max ${Math.max(...samples).toFixed(2)} ms`);
}

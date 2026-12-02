import { describe, expect, it } from "vitest";
import { chooseAiMove, type Difficulty } from "../src/lib/game/ai";
import { emptyGame, type GameState, type Player } from "../src/lib/game/engine";

const players: [Player, Player] = [
  { id: "human", name: "Player" },
  { id: "computer", name: "Computer" },
];

const startGame = (): GameState => ({ ...emptyGame(players), status: "playing" });

describe("computer opponent", () => {
  it("offers five difficulty levels and each returns a legal move", () => {
    const state = startGame();
    const difficulties: Difficulty[] = ["easy", "casual", "medium", "hard", "expert"];
    for (const difficulty of difficulties) {
      const move = chooseAiMove(state, 1, difficulty);
      expect(move).not.toBeNull();
      expect(move).toBeGreaterThanOrEqual(7);
      expect(move).toBeLessThan(14);
    }
  }, 15000);

  it("returns null when the computer has no legal pit", () => {
    const state = startGame();
    state.pits = [5, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0, 0];
    expect(chooseAiMove(state, 1, "expert")).toBeNull();
  });
});

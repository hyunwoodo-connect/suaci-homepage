import { describe, expect, it } from "vitest";

import { countCrossings } from "./geometry";
import { KNOTS } from "./knots";
import { layOut, seeded, tangle } from "./shuffle";
import { nextMove } from "./solver";

const seeds = Array.from({ length: 12 }, (_, i) => i + 1);

describe("nextMove", () => {
  it("한 구슬만 벗어난 줄 → 한 수에 끝나는 자리를 알려 준다", () => {
    for (const knot of KNOTS)
      for (const seed of seeds) {
        const rand = seeded(seed),
          homes = layOut(knot, rand),
          spots = tangle({ ...knot, moves: 1 }, homes, rand),
          move = nextMove(knot, homes, spots);
        if (!move) throw new Error("알려 줄 수가 없다");
        spots[move.bead] = { x: move.x, y: move.y };
        expect(countCrossings(spots, knot.cords)).toBe(0);
      }
  });

  it("섞어 놓은 줄 → 알려 준 대로만 따라가도 풀리고, 못에 박힌 구슬은 고르지 않는다", () => {
    for (const knot of KNOTS)
      for (const seed of seeds) {
        const rand = seeded(seed),
          homes = layOut(knot, rand),
          spots = tangle(knot, homes, rand);
        let moves = 0;
        while (countCrossings(spots, knot.cords) > 0 && moves < 12) {
          const move = nextMove(knot, homes, spots);
          if (!move) throw new Error("알려 줄 수가 없다");
          expect(knot.pins).not.toContain(move.bead);
          spots[move.bead] = { x: move.x, y: move.y };
          moves += 1;
        }
        expect(countCrossings(spots, knot.cords)).toBe(0);
      }
  });
});

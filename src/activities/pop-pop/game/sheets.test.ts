import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { COLS, SHEET_COUNT, drawOrder, laySheet } from "./sheets";

describe("drawOrder — 판마다 다른 뽁뽁이", () => {
  it("차례가 섞여도 모든 판이 한 번씩 나오고 첫 판은 맨 방울이다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const order = drawOrder(seeded(seed));
      expect(new Set(order.picks).size).toBe(SHEET_COUNT);
      expect(order.picks[0]).toBe(0);
    }
    expect(drawOrder(seeded(1))).not.toEqual(drawOrder(seeded(2)));
  });

  it("좌우를 뒤집은 판 → 방울 수가 같고 큰 방울도 판 안에 제 칸을 차지한다", () => {
    const picks = Array.from({ length: SHEET_COUNT }, (_, i) => i);
    for (const n of picks) {
      const plain = laySheet(n),
        turned = laySheet(n, { picks, flips: picks.map(() => true) });
      expect(turned.bubbles).toHaveLength(plain.bubbles.length);
      const spots = (list: typeof plain.bubbles, flip: boolean) =>
        list.map(({ u, v, isBig }) => `${flip ? COLS - u : u},${v},${isBig}`).sort();
      expect(spots(turned.bubbles, true)).toEqual(spots(plain.bubbles, false));
    }
  });
});

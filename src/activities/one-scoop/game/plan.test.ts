import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { drawPlan, swingAt } from "./swing";

describe("drawPlan — 판마다 다른 스쿠퍼", () => {
  it("배우는 세 스쿱과 마지막 구간은 같고 그 사이 차례가 판마다 다르다", () => {
    const order = (seed: number) => {
      const plan = drawPlan(seeded(seed));
      expect(swingAt(0, 20, plan)).toEqual(swingAt(0, 20));
      expect(swingAt(19, 20, plan)).toEqual(swingAt(19, 20));
      return [3, 6, 9, 11, 14].map((count) => swingAt(count, 20, plan).period).join();
    };
    const orders = [1, 2, 3, 4, 5, 6].map(order);
    expect(new Set(orders).size).toBeGreaterThan(2);
  });
});

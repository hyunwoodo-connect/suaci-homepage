import { describe, expect, it } from "vitest";

import { clamp, smooth, swing, wrap } from "./maths";

describe("game-kit maths", () => {
  it("clamp: 밖의 값 → 가까운 끝", () => {
    expect([-1, 0.5, 3].map((value) => clamp(value, 0, 2))).toEqual([0, 0.5, 2]);
  });

  it("smooth: 0..1 밖의 값 → 끝에서 멈춘다", () => {
    expect([-1, 0, 0.5, 1, 4].map(smooth)).toEqual([0, 0, 0.5, 1, 1]);
  });

  it("wrap: 음수 → 뒤에서부터 접는다", () => {
    expect([-1, 5, 12].map((value) => wrap(value, 5))).toEqual([4, 0, 2]);
  });

  it("swing: 어긋난 만큼 앞서 돈다", () => {
    expect(swing(0, 3)).toBe(0);
    expect(swing(0, 3, Math.PI / 2)).toBe(1);
  });
});

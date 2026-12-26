import { describe, expect, it } from "vitest";

import { REACH, swingAt, swingX } from "./swing";

describe("swing", () => {
  it("첫 스쿱은 콘 위를 벗어나지 않는다", () => {
    const first = swingAt(0, 20);
    for (let t = 0; t < first.period; t += 0.01) {
      const x = swingX(first, 1, t);
      expect(Math.abs(x)).toBeLessThan(0.4);
    }
    const fourth = swingAt(3, 20);
    expect(swingX(fourth, -1, 0)).toBe(-REACH);
  });

  it("둘째·셋째 스쿱은 좁게 오가다 넷째부터 끝까지 간다", () => {
    const widest = [1, 2, 3].map((count) => {
      const swing = swingAt(count, 20);
      return Math.abs(swingX(swing, 1, 0));
    });
    expect(widest).toEqual([0.5, 0.65, REACH]);
  });

  it("멈칫하는 스쿠퍼는 가운데에서도 선다", () => {
    const stutter = swingAt(12, 20);
    expect(stutter.kind).toBe("stutter");
    // 끝에서 끝까지(반 주기)의 한가운데 앞뒤로 가운데에 머문다
    const middle = stutter.period / 4;
    for (const t of [middle - 0.03, middle, middle + 0.03]) {
      const x = swingX(stutter, 1, t);
      expect(Math.abs(x)).toBeLessThan(0.01);
    }
  });

  it("올라갈수록 한 번 오가는 시간이 짧아진다", () => {
    const early = swingAt(1, 20),
      mid = swingAt(9, 20),
      late = swingAt(15, 20);
    expect(mid.period).toBeLessThan(early.period);
    expect(late.period).toBeLessThan(mid.period);
  });
});

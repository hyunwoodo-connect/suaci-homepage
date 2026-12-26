import { describe, expect, it } from "vitest";

import { demoAt } from "./demo";

describe("시연", () => {
  it("쉬다가 누른다 → 누른 시간만큼 모인다", () => {
    expect(demoAt(0.1, 0.8)).toEqual({ hold: 0, isDown: false, after: null });
    expect(demoAt(0.9, 0.8)).toMatchObject({ isDown: true, after: null });
    expect(demoAt(0.9, 0.8).hold).toBeCloseTo(0.4);
  });

  it("다음 칸까지 모이면 뗀다 → 다 모은 채로 뛰어간다", () => {
    const demo = demoAt(1.6, 0.8);
    expect(demo).toMatchObject({ hold: 0.8, isDown: false });
    expect(demo.after).toBeCloseTo(0.3);
  });

  it("끝나면 처음부터 되풀이한다", () => {
    expect(demoAt(2.5 + 0.1, 0.8)).toEqual({ hold: 0, isDown: false, after: null });
  });
});

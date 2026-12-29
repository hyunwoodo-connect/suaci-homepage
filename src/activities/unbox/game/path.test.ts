import { describe, expect, it } from "vitest";

import { lineOf, nearest, pointAt, turnsOf } from "./path";

const ELL = lineOf([
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 50 },
]);

describe("path", () => {
  it("lineOf: 꺾이는 점까지의 길이와 전체 길이", () => {
    expect(ELL.marks).toEqual([0, 100, 150]);
    expect(ELL.total).toBe(150);
  });

  it("pointAt: 길이만큼 간 자리, 밖의 값은 양 끝", () => {
    expect(pointAt(ELL, 40)).toEqual({ x: 40, y: 0 });
    expect(pointAt(ELL, 120)).toEqual({ x: 100, y: 20 });
    expect(pointAt(ELL, -5)).toEqual({ x: 0, y: 0 });
    expect(pointAt(ELL, 999)).toEqual({ x: 100, y: 50 });
  });

  it("nearest: 가장 가까운 자리와 틈", () => {
    expect(nearest(ELL, { x: 30, y: 4 }, 150)).toEqual({ along: 30, gap: 4 });
    expect(nearest(ELL, { x: 103, y: 30 }, 150)).toEqual({ along: 130, gap: 3 });
  });

  it("nearest: upTo 뒤는 보지 않는다 — 아직 못 간 데가 가까워도 닿은 것이 아니다", () => {
    const near = nearest(ELL, { x: 100, y: 40 }, 60);
    expect(near.along).toBe(60);
    expect(near.gap).toBeCloseTo(Math.hypot(40, 40));
  });

  it("turnsOf: 꺾는 각을 작은 것부터", () => {
    expect(turnsOf(ELL)).toEqual([90]);
    const zig = lineOf([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 0.001 },
      { x: 0, y: 10 },
    ]);
    expect(turnsOf(zig)).toEqual([90, 180]);
  });
});

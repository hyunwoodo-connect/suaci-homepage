import { describe, expect, it } from "vitest";

import type { Rolling } from "./push";
import { lightOf, paceOf, reachOf, roll, shove, speedFor } from "./push";
import type { Ground } from "./rules";
import { BACK_SPEED, MAKES, PULL_MOST, PUSH_MOST } from "./rules";

const FLAT: Ground = { grip: 6, slope: 0 },
  WET: Ground = { grip: 3.4, slope: 0 },
  HILL: Ground = { grip: 6, slope: 2 };

function coast(car: Rolling, ground: Ground, seconds: number) {
  for (let t = 0; t < seconds; t += 0.008) roll(car, ground, 0.008);
}

describe("push", () => {
  it("paceOf: 같은 손이면 무거운 차가 덜 따라온다", () => {
    expect(paceOf(4, MAKES.bus.mass)).toBeLessThan(paceOf(4, MAKES.sedan.mass));
    expect(paceOf(4, MAKES.sedan.mass)).toBeLessThan(paceOf(4, MAKES.mini.mass));
    expect(lightOf(1)).toBe(1);
  });

  it("paceOf: 아무리 빨리 끌어도 달리는 끝이 있고, 당기기는 느리다", () => {
    expect(paceOf(99, 1)).toBe(PUSH_MOST);
    expect(paceOf(-99, 1)).toBe(-PULL_MOST);
  });

  it("shove: 손의 빠르기로 다가갈 뿐 더해지지 않는다", () => {
    const car: Rolling = { s: 0, v: 0 };
    for (let t = 0; t < 2; t += 0.008) shove(car, 3, 1, FLAT, 0.008);
    expect(car.v).toBeCloseTo(3, 5);
    for (let t = 0; t < 1; t += 0.008) shove(car, 0, 1, FLAT, 0.008);
    expect(car.v).toBe(0);
  });

  it("reachOf·speedFor: 그 빠르기로 놓으면 그 거리에 선다", () => {
    const car: Rolling = { s: 0, v: speedFor(3, FLAT) };
    coast(car, FLAT, 4);
    expect(car.s).toBeCloseTo(3, 1);
    expect(reachOf(4, FLAT)).toBeCloseTo(16 / 12, 5);
  });

  it("빗길 → 같은 빠르기에 더 멀리 간다", () => {
    expect(reachOf(4, WET)).toBeGreaterThan(reachOf(4, FLAT) * 1.5);
  });

  it("오르막에 선 차 → 도로 굴러 내려오고, 빠르기에는 끝이 있다", () => {
    const car: Rolling = { s: 5, v: 0 };
    coast(car, HILL, 5);
    expect(car.s).toBeLessThan(0);
    expect(car.v).toBe(-BACK_SPEED);
  });
});

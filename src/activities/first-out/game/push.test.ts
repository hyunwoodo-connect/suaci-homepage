import { describe, expect, it } from "vitest";

import { kickOf, powerOf, reachOf, roll, speedFor } from "./push";
import type { Ground } from "./rules";
import { BACK_SPEED, DAYS, MAKES } from "./rules";

const FLAT: Ground = DAYS[1].ground,
  SLOPE: Ground = DAYS[2].ground,
  RAIN: Ground = DAYS[3].ground;

/** 그 빠르기로 민 차를 설 때까지 굴려 간 거리 */
function rollOut(speed: number, ground: Ground): number {
  const car = { s: 0, v: speed };
  for (let k = 0; k < 2000 && car.v > 0; k += 1) roll(car, ground, 0.004);
  return car.s;
}

describe("push", () => {
  it("kickOf: 같은 힘이면 무거운 차가 덜 간다", () => {
    expect(kickOf(0.8, MAKES.mini.mass)).toBeGreaterThan(kickOf(0.8, MAKES.sedan.mass));
    expect(kickOf(0.8, MAKES.sedan.mass)).toBeGreaterThan(kickOf(0.8, MAKES.bus.mass));
  });

  it("kickOf: 살살 밀면 버스는 꿈쩍도 안 한다", () => {
    expect(kickOf(0.1, MAKES.bus.mass)).toBe(0);
    expect(kickOf(0.1, MAKES.mini.mass)).toBeGreaterThan(0);
  });

  it("굴러간 거리는 손짓의 세기에 비례한다", () => {
    const half = rollOut(kickOf(0.4, 1), FLAT),
      whole = rollOut(kickOf(0.8, 1), FLAT);
    expect(whole / half).toBeCloseTo(2, 1);
  });

  it("powerOf·speedFor: 그 세기로 밀면 그 거리에 선다", () => {
    for (const ground of [FLAT, SLOPE, RAIN]) {
      const power = powerOf(speedFor(3, ground), MAKES.sedan.mass),
        went = rollOut(kickOf(power, MAKES.sedan.mass), ground);
      expect(went).toBeCloseTo(3, 0);
      expect(reachOf(kickOf(power, MAKES.sedan.mass), ground)).toBeCloseTo(3, 5);
    }
  });

  it("빗길 → 같은 힘에 더 멀리 간다", () => {
    const speed = kickOf(0.5, 1);
    expect(rollOut(speed, RAIN)).toBeGreaterThan(rollOut(speed, FLAT) * 1.5);
  });

  it("오르막에 선 차 → 도로 굴러 내려오고, 빠르기에는 끝이 있다", () => {
    const car = { s: 5, v: 0 };
    for (let k = 0; k < 1000; k += 1) roll(car, SLOPE, 0.008);
    expect(car.s).toBeLessThan(0);
    expect(car.v).toBe(-BACK_SPEED);
  });

  it("평지에서 튕겨 나온 차 → 마찰로 선다", () => {
    const car = { s: 5, v: -5 };
    for (let k = 0; k < 1000; k += 1) roll(car, FLAT, 0.008);
    expect(car.v).toBe(0);
    expect(car.s).toBeLessThan(5);
  });
});

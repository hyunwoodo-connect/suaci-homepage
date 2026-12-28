import { describe, expect, it } from "vitest";

import { CLUMSY, LIFTER, SKILLED, idleRound, playRound, scribbleRound } from "./testing/players";

// 한 판의 길이. 손 모형(testing/players)의 가정에서 나온 값이다 — 실제 손은 브라우저에서 잰다

const SEEDS = Array.from({ length: 24 }, (_, index) => index + 1);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

describe("pace", () => {
  it("잘하는 손(틈을 읽는다) → 거의 안 끊기고 40~58초에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(SKILLED, seed)),
      seconds = median(results.map((result) => result.ms / 1000)),
      slips = results.reduce((sum, result) => sum + result.slips, 0);
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(slips).toBeLessThanOrEqual(SEEDS.length / 4);
    expect(seconds).toBeGreaterThanOrEqual(40);
    expect(seconds).toBeLessThanOrEqual(58);
  });

  it("서툰 손(틈을 못 읽는다) → 끊기기도 하지만 누구나 2분 안에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(CLUMSY, seed)),
      seconds = median(results.map((result) => result.ms / 1000)),
      slowest = Math.max(...results.map((result) => result.ms / 1000)),
      slips = results.reduce((sum, result) => sum + result.slips, 0);
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(75);
    expect(seconds).toBeLessThanOrEqual(105);
    expect(slowest).toBeLessThan(120);
    expect(slips).toBeGreaterThan(0);
  });

  it("서툰 손은 잘하는 손보다 훨씬 느리다 → 실력이 기록을 가른다", () => {
    const skilled = median(SEEDS.map((seed) => playRound(SKILLED, seed).ms)),
      clumsy = median(SEEDS.map((seed) => playRound(CLUMSY, seed).ms));
    expect(clumsy / skilled).toBeGreaterThan(1.5);
  });

  it("별자리마다 손을 두 번 뗐다 잡는 꼼수 → 잘하는 손보다 빠르지 않다(떼서 얻는 것이 없다)", () => {
    const skilled = SEEDS.map((seed) => playRound(SKILLED, seed).ms),
      lifter = SEEDS.map((seed) => playRound(LIFTER, seed).ms),
      sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(median(lifter)).toBeGreaterThanOrEqual(median(skilled));
    expect(sum(lifter)).toBeGreaterThan(sum(skilled));
  });

  it("마구 긋는 손 → 5분을 그어도 못 깬다", () => {
    for (const seed of SEEDS.slice(0, 8)) expect(scribbleRound(seed).isCleared).toBe(false);
  });

  it("가만히 두는 손 → 못 깬다", () => {
    expect(idleRound(1).isCleared).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { CLUMSY, SKILLED, WAITER, idleRound, playRound, scribbleRound } from "./testing/players";

// 한 판의 길이. 손 모형(testing/players)의 가정에서 나온 값이다 — 실제 손은 브라우저에서 잰다

const SEEDS = Array.from({ length: 24 }, (_, index) => index + 1);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

describe("pace", () => {
  it("잘하는 손 → 한 번도 안 놓치고 40~65초에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(SKILLED, seed)),
      seconds = median(results.map((result) => result.ms / 1000));
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(results.every((result) => result.slips === 0)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(40);
    expect(seconds).toBeLessThanOrEqual(65);
  });

  it("서툰 손 → 놓치기도 하지만 누구나 2분 안에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(CLUMSY, seed)),
      slowest = Math.max(...results.map((result) => result.ms / 1000)),
      slips = results.reduce((sum, result) => sum + result.slips, 0);
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(slowest).toBeLessThan(120);
    expect(slips).toBeGreaterThan(0);
  });

  it("서툰 손은 잘하는 손보다 훨씬 느리다 → 실력이 기록을 가른다", () => {
    const skilled = median(SEEDS.map((seed) => playRound(SKILLED, seed).ms)),
      clumsy = median(SEEDS.map((seed) => playRound(CLUMSY, seed).ms));
    expect(clumsy / skilled).toBeGreaterThan(1.5);
  });

  it("외우지 않고 비춰 줄 때만 따라가는 손 → 2분 안에 못 깬다", () => {
    const results = SEEDS.map((seed) => playRound(WAITER, seed, 120000));
    expect(results.some((result) => result.isCleared)).toBe(false);
  });

  it("마구 긋는 손 → 5분을 그어도 못 깬다", () => {
    for (const seed of SEEDS.slice(0, 8)) expect(scribbleRound(seed).isCleared).toBe(false);
  });

  it("가만히 두는 손 → 못 깬다", () => {
    expect(idleRound(1).isCleared).toBe(false);
  });
});

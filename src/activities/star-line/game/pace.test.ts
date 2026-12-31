import { describe, expect, it } from "vitest";

import type { Hand } from "./testing/players";
import {
  CLUMSY,
  LIFTER,
  PATIENT,
  QUICK,
  SKILLED,
  blind,
  idleRound,
  playRound,
  scribbleRound,
} from "./testing/players";

// 한 판의 길이. 손 모형(testing/players)의 가정에서 나온 값이다 — 실제 손은 브라우저에서 잰다

const SEEDS = Array.from({ length: 16 }, (_, index) => index + 1);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function medianSeconds(hand: Hand): number {
  return median(SEEDS.map((seed) => playRound(hand, seed).ms / 1000));
}

describe("pace", { timeout: 120000 }, () => {
  it.each([
    ["아주 빠른 손", QUICK],
    ["잘하는 손", SKILLED],
    ["그 사이의 손", { ...SKILLED, speed: 0.9, aimMs: 350, lookMs: 700 }],
    ["느린 손", PATIENT],
  ])("%s: 지나가는 것을 안 보고 긋는다 → 보고 긋는 같은 손보다 8초 넘게 늦다", (_, hand) => {
    const watching = medianSeconds(hand),
      unseeing = medianSeconds(blind(hand));
    expect(unseeing - watching).toBeGreaterThan(8);
  });

  it.each([
    ["아주 빠른 손", 30, QUICK],
    ["잘하는 손", 30, SKILLED],
    // 느린 손은 틈을 기다리는 시간이 길어 아직 여섯 판을 진다
    ["느린 손", 26, PATIENT],
  ])(
    "%s: 같은 하늘 32판을 보고도 안 보고도 긋는다 → 보고 긋는 쪽이 %i판 이상에서 더 빠르다",
    (_, least, hand) => {
      const skies = Array.from({ length: 32 }, (__, index) => index + 1),
        wins = skies.filter((seed) => playRound(hand, seed).ms < playRound(blind(hand), seed).ms);
      expect(wins.length).toBeGreaterThanOrEqual(least);
    },
  );

  it("아주 빠른 손이 다 보고 긋는다 → 틈을 기다리느라 못 긋는 시간은 한 판에 7초가 안 된다", () => {
    const waited = SEEDS.map((seed) => playRound(QUICK, seed).waitedMs / 1000);
    expect(median(waited)).toBeLessThan(7);
  });

  it("잘하는 손(틈을 읽는다) → 거의 안 끊기고 34~50초에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(SKILLED, seed)),
      seconds = median(results.map((result) => result.ms / 1000)),
      slips = results.reduce((sum, result) => sum + result.slips, 0);
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(slips).toBeLessThanOrEqual(SEEDS.length / 4);
    expect(seconds).toBeGreaterThanOrEqual(34);
    expect(seconds).toBeLessThanOrEqual(50);
  });

  it("서툰 손(두 번에 한 번만 본다) → 끊기기도 하지만 대개 2분 안에 깬다", () => {
    const results = SEEDS.map((seed) => playRound(CLUMSY, seed)),
      seconds = median(results.map((result) => result.ms / 1000)),
      slowest = Math.max(...results.map((result) => result.ms / 1000)),
      slips = results.reduce((sum, result) => sum + result.slips, 0);
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(68);
    expect(seconds).toBeLessThanOrEqual(105);
    expect(slowest).toBeLessThan(135);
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

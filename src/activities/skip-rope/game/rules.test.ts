import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { SKIPS } from "../goal";
import { Program } from "./bundles";
import { Round } from "./rules";
import type { Skill } from "./testing";
import { playBlind, playWith } from "./testing";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const GOOD: Skill = { jitter: 0.03, fooled: 0.02, wrong: 0.005, short: 0.01 },
  MIDDLE: Skill = { jitter: 0.065, fooled: 0.25, wrong: 0.05, short: 0.12 },
  POOR: Skill = { jitter: 0.085, fooled: 0.4, wrong: 0.09, short: 0.25 };

function times(skill: Skill, seeds = 60) {
  const plays = range(seeds).map((seed) => playWith(seed, skill)),
    seconds = plays.map((one) => one.seconds).sort((a, b) => a - b),
    misses = plays.map((one) => one.misses).sort((a, b) => a - b),
    middle = Math.floor(seeds / 2);
  const summary = {
    least: seconds[0],
    middle: seconds[middle],
    most: seconds[seeds - 1],
    misses: misses[middle],
  };
  if (process.env.SHOW) console.log(JSON.stringify(summary));
  return summary;
}

describe("Round", () => {
  it("잘하는 손 → 42~55초", () => {
    const good = times(GOOD);
    expect(good.least).toBeGreaterThan(40);
    expect(good.middle).toBeGreaterThan(42);
    expect(good.middle).toBeLessThan(55);
  });

  it("한 번도 어긋나지 않는 손 → 그래도 30초를 넘는다", () => {
    const exact = times({ jitter: 0, fooled: 0, wrong: 0, short: 0 });
    expect(exact.least).toBeGreaterThan(30);
  });

  it("보통 손 → 여러 번 걸리고 60~85초", () => {
    const middle = times(MIDDLE);
    expect(middle.misses).toBeGreaterThanOrEqual(3);
    expect(middle.middle).toBeGreaterThan(60);
    expect(middle.middle).toBeLessThan(85);
  });

  it("서툰 손 → 어느 판이나 130초 안에 깬다", () => {
    const poor = times(POOR);
    expect(poor.most).toBeLessThan(130);
  });

  it("손을 놓은 손 → 첫 줄도 못 넘는다", () => {
    const best = range(5).map((seed) => playBlind(seed, 1, () => {}));
    expect(Math.max(...best)).toBe(0);
  });

  it("일정하게 톡톡 누르는 손 → 어떤 빠르기로도 못 깬다", () => {
    const best = [0.08, 0.15, 0.25, 0.35, 0.45, 0.6, 0.8, 0.95, 1.1].map((every) => {
      const each = range(8).map((seed) =>
        playBlind(seed, every, (round) => {
          round.press();
          round.release();
        }),
      );
      return Math.max(...each);
    });
    if (process.env.SHOW) console.log("tap", best);
    expect(Math.max(...best)).toBeLessThan(SKIPS);
  });

  it("꾹꾹 오래 누르는 손 → 못 깬다", () => {
    const best = [0.5, 0.7, 0.9, 1, 1.15, 1.3].map((every) => {
      const each = range(8).map((seed) =>
        playBlind(seed, every, (round) => {
          round.release();
          round.press();
        }),
      );
      return Math.max(...each);
    });
    if (process.env.SHOW) console.log("hold", best);
    expect(Math.max(...best)).toBeLessThan(SKIPS);
  });

  it("뛰기와 엎드리기를 번갈아 하는 손, 엎드리기만 하는 손 → 못 깬다", () => {
    const best = [0.3, 0.45, 0.6, 0.9].flatMap((every) => {
      const swap = range(8).map((seed) =>
        playBlind(seed, every, (round, i) => {
          if (i % 2 === 0) round.press();
          else round.duck();
          round.release();
        }),
      );
      const flat = range(8).map((seed) => playBlind(seed, every, (round) => void round.duck()));
      return [Math.max(...swap), Math.max(...flat)];
    });
    if (process.env.SHOW) console.log("swap", best);
    expect(Math.max(...best)).toBeLessThan(SKIPS);
  });

  it("처음 세 줄 → 손짓할 때까지 기다리고, 그 뒤로는 기다리지 않는다", () => {
    const round = new Round(seeded(7));
    for (let i = 0; i < 3; i += 1) {
      for (let t = 0; t < 4; t += 0.01) round.advance(0.01);
      expect(round.waiting).not.toBeNull();
      expect(round.count).toBe(i);
      round.press();
      round.release();
      for (let t = 0; t < 0.5; t += 0.01) round.advance(0.01);
    }
    expect(round.count).toBe(3);
    for (let t = 0; t < 1.5; t += 0.01) round.advance(0.01);
    expect(round.misses).toBe(1);
  });

  it("높은 줄과 두 줄 → 마지막 판 앞에서 한 번씩 배운다", () => {
    for (const seed of range(40)) {
      const taught = lessonsOf(seed);
      expect(taught.high).toBeLessThan(3);
      expect(taught.double).toBeLessThan(3);
    }
  });

  it("일찍 뛰면 early, 안 뛰면 late", () => {
    const slips = [0.5, 9].map((ahead) => slipAt(ahead));
    expect(slips).toEqual(["early", "late"]);
  });

  it("손짓이 다르면 → 맞는 손짓을 알린다", () => {
    const needs = new Set(range(30).flatMap((seed) => needsOf(seed)));
    expect([...needs].sort()).toEqual(["duck", "hold"]);
  });

  it("마지막 일곱 → 세 손짓이 섞이고 마지막 하나는 오래 뜸을 들인다", () => {
    for (const seed of range(40)) {
      const beats = new Program(seeded(seed)).finale(7),
        kinds = new Set(beats.map((one) => one.type)),
        skips = beats.reduce((sum, one) => sum + (one.type === "double" ? 2 : 1), 0);
      expect(kinds.size).toBe(3);
      expect(skips).toBe(7);
      expect(beats.at(-1)?.isSnap).toBe(true);
    }
  });

  it("씨앗이 다르면 → 줄의 차례가 다르다", () => {
    const orders = range(20).map((seed) => {
      const seen: string[] = [],
        round = new Round(seeded(seed));
      for (let i = 0; i < 3; i += 1) {
        round.press();
        round.release();
        for (let t = 0; t < 1.6; t += 0.01) round.advance(0.01);
      }
      for (const pass of round.passes) {
        const gap = pass.at.toFixed(2);
        seen.push(`${pass.shape}${gap}`);
      }
      return seen.join();
    });
    expect(new Set(orders).size).toBeGreaterThan(15);
  });

  it("짧은 뜀 → 두 줄 돌리기의 둘째 줄에 걸린다, 오래 뜬 뜀 → 둘 다 넘는다", () => {
    const short = playWith(3, { jitter: 0, fooled: 0, wrong: 0, short: 1 }, 60),
      long = playWith(3, { jitter: 0, fooled: 0, wrong: 0, short: 0 }, 60);
    expect(short.misses).toBeGreaterThan(0);
    expect(long.misses).toBe(0);
  });
});

/** 기다려 주는 줄이 나온 판(stage). 안 나왔으면 9 */
function lessonsOf(seed: number) {
  const taught = { high: 9, double: 9 };
  const round = new Round(seeded(seed));
  playRound(round, () => {
    const { waiting } = round;
    if (waiting?.kind === "high") taught.high = Math.min(taught.high, round.stage);
    else if (waiting?.double) taught.double = Math.min(taught.double, round.stage);
  });
  return taught;
}

/** 넷째 줄보다 ahead 초 먼저 뛰었을 때 걸린 까닭 */
function slipAt(ahead: number) {
  const round = new Round(seeded(7));
  let slip: string | null = null,
    isDone = false;
  for (let clock = 0; clock < 20 && round.misses === 0; clock += 0.01) {
    const events = round.advance(0.01);
    for (const event of events) if (event.type === "caught") slip = event.slip;
    if (round.waiting) round.press();
    round.release();
    const isDue = round.count === 3 && round.passes[0].at - round.time <= ahead;
    if (!isDue || isDone || ahead > 5) continue;
    isDone = true;
    round.press();
  }
  return slip;
}

/** 어긋나지 않는 손으로 끝까지 */
function playRound(round: Round, look: () => void) {
  let done = -1,
    letGo = Infinity;
  for (let clock = 0; clock < 120 && !round.isClear; clock += 0.01) {
    round.advance(0.01);
    look();
    if (clock > letGo) {
      round.release();
      letGo = Infinity;
    }
    const pass = round.waiting ?? round.passes.find((one) => one.double !== "second");
    if (!pass || pass.id === done || round.time < pass.at - 0.25) continue;
    if (!round.waiting && round.time < pass.at - 0.2) continue;
    done = pass.id;
    if (pass.kind === "high") round.duck();
    else round.press();
    letGo = clock + (pass.double ? 0.4 : 0.08);
  }
}

/** 어떤 줄에나 짧게 톡만 뛰는 손이 들은 맞는 손짓 */
function needsOf(seed: number) {
  const round = new Round(seeded(seed)),
    needs: string[] = [];
  let done = -1;
  for (let clock = 0; clock < 60; clock += 0.01) {
    for (const event of round.advance(0.01))
      if (event.type === "caught" && event.slip !== "early" && event.slip !== "late")
        needs.push(event.slip);
    round.release();
    const pass = round.waiting ?? round.passes.find((one) => one.double !== "second");
    if (!pass || pass.id === done) continue;
    // 배우는 줄은 맞게 넘고, 그다음부터 톡만 뛴다
    if (round.waiting) {
      done = pass.id;
      if (pass.kind === "high") round.duck();
      else round.press();
    } else if (round.time >= pass.at - 0.2) {
      done = pass.id;
      round.press();
    }
  }
  return needs;
}

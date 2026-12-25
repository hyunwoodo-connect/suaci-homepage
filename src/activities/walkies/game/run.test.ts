import { describe, expect, it } from "vitest";

import { WALKIES_GOAL } from "../goal";
import type { Thing, ThingKind } from "./course";
import { isBlock } from "./course";
import type { Run, RunEvent } from "./run";
import { DOWN_SECONDS, TURBO_SECONDS, command, startRun, stepRun } from "./run";
import { seeded } from "./seeded";
import type { Move } from "./swipe";

const DT = 1 / 60;

/** 길에 이것만 있는 판 */
function runWith(...things: [ThingKind, number, number][]): Run {
  const run = startRun(seeded(1), null);
  run.course.rowAt = Infinity;
  run.things = things.map(([kind, lane, s], id): Thing => ({ id, kind, lane, s, y: 0.62 }));
  return run;
}

function go(run: Run, seconds: number): RunEvent["type"][] {
  const types: RunEvent["type"][] = [];
  for (let t = 0; t < seconds; t += DT) for (const e of stepRun(run, DT)) types.push(e.type);
  return types;
}

/** s 에 닿을 때까지 */
function goTo(run: Run, s: number): RunEvent["type"][] {
  const types: RunEvent["type"][] = [];
  while (run.s < s) types.push(...go(run, DT));
  return types;
}

/** 다음 줄을 보고 알맞게 움직이는 사람(mistakes: 줄을 못 보고 지나치는 비율) */
function walk(seed: number, mistakes: number, limit = 300): { run: Run; seconds: number } {
  const run = startRun(seeded(seed), WALKIES_GOAL.count);
  const luck = seeded(seed + 500);
  let planned = -1,
    seconds = 0,
    isBlind = false;
  while (seconds < limit) {
    if (stepRun(run, DT).some((e) => e.type === "clear")) break;
    seconds += DT;
    const next = run.things.find((t) => t.s > run.s + 0.5 && t.kind !== "ball");
    if (!next || next.s - run.s > 8) continue;
    const row = run.things.filter((t) => Math.abs(t.s - next.s) < 2.2);
    if (planned !== next.s) {
      planned = next.s;
      isBlind = luck() < mistakes;
    }
    if (isBlind) continue;
    const open = [0, 1, 2].filter((lane) => !row.some((t) => t.lane === lane && isBlock(t.kind)));
    const best = open.find((lane) => row.some((t) => t.lane === lane && t.kind === "ball"));
    const near = [...open].sort((a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane))[0];
    const target = best ?? near;
    if (target !== run.lane) command(run, target > run.lane ? "right" : "left");
    const here = row.find((t) => t.lane === target && t.kind !== "ball");
    if (here && here.s - run.s < 2.6 && run.y === 0 && run.duck < 0.1) {
      if (here.kind === "bench") command(run, "up");
      if (here.kind === "gate") command(run, "down");
    }
  }
  return { run, seconds };
}

describe("stepRun", () => {
  it("벤치에 그냥 간다 → 공 둘을 떨어뜨리고 넘어졌다가 다시 끌려간다", () => {
    const run = runWith(["bench", 1, 12]);
    run.balls = 5;
    expect(goTo(run, 11.5)).not.toContain("hit");
    expect(go(run, 0.3)).toContain("hit");
    expect(run.balls).toBe(3);
    const stopped = run.s;
    go(run, DOWN_SECONDS / 2);
    expect(run.s).toBe(stopped);
    expect(go(run, DOWN_SECONDS)).toContain("up");
    expect(run.s).toBeGreaterThan(stopped);
  });

  it("벤치를 뛴다·현수막을 숙인다 → 지나간다", () => {
    for (const [kind, move] of [
      ["bench", "up"],
      ["gate", "down"],
    ] as [ThingKind, Move][]) {
      // prettier-ignore
      const run = runWith([kind, 1, 14]);
      goTo(run, 12);
      command(run, move);
      expect(goTo(run, 18)).not.toContain("hit");
    }
  });

  it("현수막을 뛴다 → 걸린다", () => {
    const run = runWith(["gate", 1, 14]);
    goTo(run, 12);
    command(run, "up");
    expect(goTo(run, 14.2)).toContain("hit");
  });

  it("코앞에서 줄을 바꾼다 → 비켜 간다", () => {
    const run = runWith(["cart", 1, 14]);
    goTo(run, 12.6);
    command(run, "left");
    expect(goTo(run, 18)).not.toContain("hit");
  });

  it("땅에 닿기 직전에 뛰기를 누른다 → 닿자마자 또 뛴다", () => {
    const run = runWith();
    go(run, 1);
    command(run, "up");
    go(run, 0.5);
    expect(run.y).toBeGreaterThan(0);
    command(run, "up");
    expect(go(run, 0.25)).toEqual(expect.arrayContaining(["land", "jump"]));
  });

  it("뼈다귀 → 폭주하는 동안 장애물을 날리고 옆 줄의 공까지 줍는다", () => {
    const run = runWith(["bone", 1, 10], ["cart", 1, 20], ["ball", 2, 26]);
    const types = go(run, TURBO_SECONDS);
    expect(types).toEqual(expect.arrayContaining(["bone", "smash", "ball"]));
    expect(types).not.toContain("hit");
  });

  it("일어난 직후 → 잠깐은 부딪히지 않는다", () => {
    const run = runWith(["cart", 1, 10], ["cart", 1, 12]);
    go(run, 6);
    expect(run.hits).toBe(1);
  });
});

describe("산책 한 판", () => {
  it("잘하는 사람 → 넘어지지 않고 36~62초에 깬다", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { run, seconds } = walk(seed, 0);
      expect(run.hits).toBe(0);
      expect(seconds).toBeGreaterThan(36);
      expect(seconds).toBeLessThan(62);
    }
  });

  it("셋에 하나를 놓치는 사람 → 그래도 2분 반 안에 깬다", () => {
    const times = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((seed) => walk(seed, 0.35).seconds);
    for (const seconds of times) {
      expect(seconds).toBeGreaterThan(45);
      expect(seconds).toBeLessThan(150);
    }
  });

  it("마구 누른다 → 30초 안에는 못 깬다", () => {
    const moves: Move[] = ["left", "right", "up", "down"];
    for (let seed = 1; seed <= 40; seed += 1) {
      const rand = seeded(seed);
      const run = startRun(rand, WALKIES_GOAL.count);
      const types: string[] = [];
      for (let t = 0; t < 30; t += DT) {
        command(run, moves[Math.floor(rand() * 4)]);
        types.push(...stepRun(run, DT).map((e) => e.type));
      }
      expect(types).not.toContain("clear");
    }
  });

  it("다 모은 자리에 장애물이 겹쳐 있다 → 넘어지지 않고 깬다", () => {
    const run = runWith(["ball", 1, 8], ["cart", 1, 8]);
    run.goal = 1;
    // 한 번에 길게 가도 깬 순간 멈춘다
    const types = stepRun(run, 3).map((e) => e.type);
    expect(types).toContain("clear");
    expect(types).not.toContain("hit");
    expect(run.balls).toBe(1);
  });
});

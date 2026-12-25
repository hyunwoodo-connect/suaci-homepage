import { describe, expect, it } from "vitest";

import { ONE_SCOOP_GOAL } from "../goal";
import type { Tower, TowerEvent } from "./tower";
import {
  REFILL,
  dangerOf,
  isReady,
  keepStacking,
  scooperX,
  snapWidth,
  startTower,
  stepTower,
  topX,
} from "./tower";

const DT = 1 / 60;

// 꼭대기에서 off 만큼 벗어난 자리를 지날 때 떨어뜨리고, 얹힐 때까지 돌린다
function dropAt(tower: Tower, off: number): TowerEvent[] {
  const seen: TowerEvent[] = [];
  for (let i = 0; i < 60 * 12; i += 1) {
    const aim = topX(tower) + off;
    const isHere = isReady(tower) && Math.abs(scooperX(tower) - aim) < 0.03;
    seen.push(...stepTower(tower, isHere, DT));
    if (seen.some(({ type }) => type === "land" || type === "miss")) return seen;
  }
  throw new Error("떨어지지 않았다");
}

function until(tower: Tower, isDone: () => boolean): TowerEvent[] {
  const seen: TowerEvent[] = [];
  for (let i = 0; i < 60 * 12 && !isDone(); i += 1) seen.push(...stepTower(tower, false, DT));
  return seen;
}

function play(goal: number, choose: (tower: Tower) => boolean, limit: number) {
  const tower = startTower(goal);
  let seconds = 0;
  while (seconds < limit) {
    const isDropping = choose(tower);
    const events = stepTower(tower, isDropping, DT);
    seconds += DT;
    if (events.some(({ type }) => type === "clear")) return { tower, seconds };
  }
  return { tower, seconds: Infinity };
}

describe("tower", () => {
  it("가운데에 떨어뜨리면 딱 붙고, 이어질수록 '딱'이 넓어진다", () => {
    const tower = startTower(20);
    const events = [...dropAt(tower, 0), ...dropAt(tower, 0)];
    const lands = events.filter((e) => e.type === "land");
    expect(lands.map((e) => e.isSnap)).toEqual([true, true]);
    expect(tower.combo).toBe(2);
    expect(tower.layers.every((layer) => layer.offset === 0)).toBe(true);
    expect(snapWidth(3)).toBeGreaterThan(snapWidth(0));
  });

  it("벗어나면 벗어난 만큼 비스듬히 얹히고 탑이 흔들린다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    dropAt(tower, 0.25);
    expect(tower.layers[1].offset).toBeGreaterThan(0.15);
    expect(tower.combo).toBe(0);
    expect(Math.abs(tower.swaySpeed)).toBeGreaterThan(0);
  });

  it("너무 벗어나면 그 스쿱만 흘리고 탑은 그대로다", () => {
    const tower = startTower(20);
    for (let i = 0; i < 4; i += 1) dropAt(tower, 0);
    dropAt(tower, 0.98);
    expect(tower.layers).toHaveLength(4);
    expect(tower.spilled).toBe(1);
  });

  it("꼭대기를 스치면 위의 두 개를 데려가되 맨 아래는 남는다", () => {
    const tower = startTower(20);
    for (let i = 0; i < 2; i += 1) dropAt(tower, 0);
    dropAt(tower, 0.65);
    expect(tower.layers).toHaveLength(1);
    expect(tower.spilled).toBe(2);
  });

  it("한쪽으로 계속 얹으면 휘청하고 위의 셋만 쏟은 뒤 이어 간다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    const seen: TowerEvent[] = [];
    for (let i = 0; i < 8 && tower.mode === "play"; i += 1) seen.push(...dropAt(tower, 0.3));
    const before = tower.layers.length;
    expect(tower.mode).toBe("teeter");
    expect(seen.some(({ type }) => type === "warn")).toBe(true);
    until(tower, () => tower.mode === "play");
    expect(tower.layers).toHaveLength(Math.max(1, before - 3));
    expect(dangerOf(tower)).toBeLessThan(0.6);
  });

  it("준비되기 전에 누르면 떨어지지 않는다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    const events = stepTower(tower, true, DT);
    expect(events.map(({ type }) => type)).toEqual(["early"]);
    expect(tower.drop).toBeNull();
  });

  it("목표를 채우면 한 번 알리고 멈춘다. 계속 놀면 그 위에 쌓는다", () => {
    const tower = startTower(2);
    const seen = [...dropAt(tower, 0), ...dropAt(tower, 0)];
    expect(seen.filter(({ type }) => type === "clear")).toHaveLength(1);
    expect(stepTower(tower, true, DT)).toEqual([]);
    keepStacking(tower);
    dropAt(tower, 0);
    expect(tower.layers).toHaveLength(3);
    expect(tower.mode).toBe("play");
  });

  it("아무리 빨라도 30초 안에는 못 깬다", () => {
    expect(REFILL * (ONE_SCOOP_GOAL.count - 1)).toBeGreaterThan(30);
  });

  it("연타로는 100초 안에 못 깬다", () => {
    const { seconds } = play(ONE_SCOOP_GOAL.count, () => true, 100);
    expect(seconds).toBe(Infinity);
  });

  it("잘하는 사람은 40~65초에 깬다", () => {
    const aim = (tower: Tower) => {
      const away = scooperX(tower) - topX(tower);
      return isReady(tower) && Math.abs(away) < 0.06;
    };
    const { seconds } = play(ONE_SCOOP_GOAL.count, aim, 100);
    expect(seconds).toBeGreaterThan(38);
    expect(seconds).toBeLessThan(65);
  });

  it("첫 스쿱이 비껴 얹혀도 쏟을 것이 없으니 멈추지 않는다", () => {
    const tower = startTower(20);
    dropAt(tower, 0.35);
    expect(tower.layers).toHaveLength(1);
    expect(tower.mode).toBe("play");
  });
});

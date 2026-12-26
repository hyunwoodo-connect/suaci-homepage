import { describe, expect, it } from "vitest";

import { ONE_SCOOP_GOAL } from "../goal";
import type { Tower, TowerEvent } from "./tower";
import {
  dangerOf,
  isReady,
  keepStacking,
  leanOf,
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
  it("첫 스쿱 전에 오래 기다려도 판의 시간은 가지 않는다 — 기다렸다 시작하면 쉬워지지 않게", () => {
    const tower = startTower(ONE_SCOOP_GOAL.count);
    for (let i = 0; i < 60 * 90; i += 1) stepTower(tower, false, DT);
    expect(tower.time).toBe(0);
    dropAt(tower, 0);
    expect(tower.time).toBeGreaterThan(0);
  });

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

  it("꼭대기를 스치면 위의 하나를 데려간다. 셋을 쌓기 전에는 스쳐도 잃지 않는다", () => {
    const tower = startTower(20);
    for (let i = 0; i < 4; i += 1) dropAt(tower, 0);
    dropAt(tower, 0.5);
    expect(tower.layers).toHaveLength(3);
    expect(tower.spilled).toBe(2);
    dropAt(tower, 0.5);
    expect(tower.layers).toHaveLength(2);
    dropAt(tower, 0.5);
    expect(tower.layers).toHaveLength(2);
    expect(tower.spilled).toBe(5);
  });

  it("한쪽으로 계속 얹으면 휘청하고 위의 둘만 쏟은 뒤 이어 간다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    const seen: TowerEvent[] = [];
    for (let i = 0; i < 8 && tower.mode === "play"; i += 1) seen.push(...dropAt(tower, 0.3));
    const before = tower.layers.length;
    expect(tower.mode).toBe("teeter");
    expect(seen.some(({ type }) => type === "warn")).toBe(true);
    until(tower, () => tower.mode === "play");
    expect(tower.layers).toHaveLength(Math.max(1, before - 2));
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

  // 가장 서두르는 사람: 꼭대기에서 width 안에 들어오자마자 놓는다(좁으면 딱만, 넓으면 얹히기만 하면)
  it.each([0.03, 0.085, 0.14, 0.2, 0.3, 0.42, 0.5])(
    "얹히자마자(%f m 안) 놓아도 30초 안에는 못 깬다",
    (width) => {
      const rush = (tower: Tower) => {
        const away = scooperX(tower) - topX(tower);
        return isReady(tower) && Math.abs(away) <= width;
      };
      const { seconds } = play(ONE_SCOOP_GOAL.count, rush, 100);
      expect(seconds).toBeGreaterThan(31);
    },
  );

  it("연타로는 100초 안에 못 깬다", () => {
    const { seconds } = play(ONE_SCOOP_GOAL.count, () => true, 100);
    expect(seconds).toBe(Infinity);
  });

  it("잘하는 사람은 31~60초에 깬다", () => {
    const aim = (tower: Tower) => {
      const away = scooperX(tower) - topX(tower);
      return isReady(tower) && Math.abs(away) < 0.06;
    };
    const { seconds } = play(ONE_SCOOP_GOAL.count, aim, 100);
    expect(seconds).toBeGreaterThan(31);
    expect(seconds).toBeLessThan(60);
  });

  it("첫 스쿱은 아무 때나 놓아도 콘 가운데 가까이에 얹힌다", () => {
    for (const wait of [0, 0.4, 0.75, 1.1, 1.9, 2.6]) {
      const tower = startTower(20);
      until(tower, () => tower.time >= wait);
      const seen = [...stepTower(tower, true, DT), ...until(tower, () => tower.layers.length > 0)];
      expect(seen.some(({ type }) => type === "miss")).toBe(false);
      expect(tower.layers).toHaveLength(1);
      expect(Math.abs(tower.layers[0].offset)).toBeLessThanOrEqual(0.1);
      expect(tower.mode).toBe("play");
    }
  });

  it("첫 스쿱의 '딱'은 스쿠퍼가 가운데 있을 때만이다", () => {
    const far = startTower(20);
    const seen = [...stepTower(far, true, DT), ...until(far, () => far.layers.length > 0)];
    const land = seen.find((e) => e.type === "land");
    expect(land?.isSnap).toBe(false);
    const near = startTower(20);
    const lands = dropAt(near, 0).filter((e) => e.type === "land");
    expect(lands[0].isSnap).toBe(true);
  });

  it("딱 맞히면 많이 휜 탑도 펴져서 쏟아지지 않는다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    // 쏟아지기 직전까지 한쪽으로 휜 탑
    tower.layers.push({ id: 90, offset: 0.3, size: 1 }, { id: 91, offset: 0.14, size: 1 });
    expect(Math.abs(leanOf(tower.layers))).toBeGreaterThan(0.24);
    const seen = dropAt(tower, 0);
    const land = seen.find((e) => e.type === "land");
    expect(land?.isSnap).toBe(true);
    expect(tower.mode).toBe("play");
    expect(Math.abs(leanOf(tower.layers))).toBeLessThan(0.22);
    until(tower, () => tower.time > 20);
    expect(tower.layers).toHaveLength(4);
  });

  it("딱을 이으면 다음 스쿱이 빨리 오고, 비껴 얹으면 늦게 온다", () => {
    const wait = (tower: Tower) => {
      const before = tower.time;
      until(tower, () => isReady(tower));
      return tower.time - before;
    };
    const streak = startTower(20);
    for (let i = 0; i < 6; i += 1) dropAt(streak, 0);
    const quick = wait(streak);
    const once = startTower(20);
    for (let i = 0; i < 5; i += 1) dropAt(once, 0);
    dropAt(once, 0.25);
    dropAt(once, 0);
    const plain = wait(once);
    const off = startTower(20);
    for (let i = 0; i < 5; i += 1) dropAt(off, 0);
    dropAt(off, 0.25);
    const slow = wait(off);
    expect(quick).toBeLessThan(plain - 0.05);
    expect(slow).toBeGreaterThan(plain + 0.5);
  });

  it("배우는 동안(셋째 스쿱까지)에는 비껴 얹어도 다음 스쿱이 늦지 않는다", () => {
    const wait = (tower: Tower) => {
      const before = tower.time;
      until(tower, () => isReady(tower));
      return tower.time - before;
    };
    const learning = startTower(20);
    dropAt(learning, 0);
    dropAt(learning, 0.25);
    const early = wait(learning);
    const later = startTower(20);
    for (let i = 0; i < 5; i += 1) dropAt(later, 0);
    dropAt(later, 0.25);
    expect(wait(later)).toBeGreaterThan(early + 0.7);
  });

  it("휜 탑에 딱을 놓으면 기울기가 줄어든다", () => {
    const tower = startTower(20);
    dropAt(tower, 0);
    tower.layers.push({ id: 90, offset: 0.02, size: 1 }, { id: 91, offset: 0.4, size: 1 });
    const before = Math.abs(leanOf(tower.layers));
    const seen = dropAt(tower, 0);
    expect(seen.find((e) => e.type === "land")?.isSnap).toBe(true);
    expect(Math.abs(leanOf(tower.layers))).toBeLessThan(before);
  });

  it("휘청을 건너뛰고 쏟아지지 않는다: 한 번에 넘으면 이번은 휘청, 다음에 쏟아진다", () => {
    const tower = startTower(20);
    for (let i = 0; i < 4; i += 1) dropAt(tower, 0);
    // 휘청 선 바로 아래까지 휜 탑
    tower.layers[2].offset = 0.2;
    tower.layers[3].offset = 0.16;
    expect(Math.abs(leanOf(tower.layers))).toBeLessThan(0.16);
    const first = dropAt(tower, 0.4);
    expect(Math.abs(leanOf(tower.layers))).toBeGreaterThan(0.25);
    expect(first.filter(({ type }) => type === "warn")).toHaveLength(1);
    expect(tower.mode).toBe("play");
    dropAt(tower, 0.2);
    expect(tower.mode).toBe("teeter");
  });

  it("오래 걸리는 판은 더 벗어나도 얹힌다", () => {
    const early = startTower(20);
    for (let i = 0; i < 3; i += 1) dropAt(early, 0);
    dropAt(early, 0.52);
    expect(early.layers).toHaveLength(2);
    const late = startTower(20);
    for (let i = 0; i < 3; i += 1) dropAt(late, 0);
    while (late.time < 95) stepTower(late, false, DT);
    dropAt(late, 0.52);
    expect(late.layers).toHaveLength(4);
  });
});

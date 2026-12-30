import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { WALKIES_GOAL } from "../goal";
import type { Thing } from "./course";
import { LESSON_END, ballBudget, createCourse, isBlock, layCourse, setBack } from "./course";
import { LANES } from "./rules";
import { maxSpeed } from "./run";

const SOLID = ["bench", "gate", "cart", "stroller"];

function longCourse(seed: number): Thing[] {
  const course = createCourse(seeded(seed));
  return layCourse(course, 3000);
}

function rowsOf(things: Thing[]): Thing[][] {
  const rows = new Map<number, Thing[]>();
  for (const thing of things) {
    if (!SOLID.includes(thing.kind)) continue;
    rows.set(thing.s, [...(rows.get(thing.s) ?? []), thing]);
  }
  return [...rows.values()];
}

describe("layCourse", () => {
  it("어느 줄이든 → 막히지 않은 칸이 하나는 있다", () => {
    for (let seed = 1; seed <= 60; seed += 1)
      for (const row of rowsOf(longCourse(seed))) {
        const blocked = row.filter((thing) => isBlock(thing.kind)).length;
        expect(blocked).toBeLessThan(LANES);
      }
  });

  it("줄과 줄 사이 → 가장 빠를 때도 0.75초는 있다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const at = rowsOf(longCourse(seed)).map((row) => row[0].s);
      for (let i = 1; i < at.length; i += 1)
        expect((at[i] - at[i - 1]) / maxSpeed(1000)).toBeGreaterThan(0.75);
    }
  });

  it("막힌 칸에는 → 공이 없다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const things = longCourse(seed);
      const blocks = things.filter((thing) => isBlock(thing.kind));
      for (const ball of things.filter((thing) => thing.kind === "ball"))
        expect(blocks.some((b) => b.lane === ball.lane && Math.abs(b.s - ball.s) < 3)).toBe(false);
    }
  });

  it("처음 네 줄 → 가만히 가도 공이 있고, 비키기·뛰기·숙이기를 차례로 하나씩", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const course = createCourse(seeded(seed), true);
      const things = layCourse(course, LESSON_END);
      const rows = rowsOf(things).map((row) => row.map((thing) => `${thing.kind}${thing.lane}`));
      expect(rows).toEqual([
        ["stroller0"],
        ["stroller1"],
        ["bench0", "bench1", "bench2"],
        ["gate0", "gate1", "gate2"],
      ]);
      const first = things.filter((thing) => thing.kind === "ball").slice(0, 3);
      expect(first.map((ball) => ball.lane)).toEqual([1, 1, 1]);
      expect(things.filter((thing) => thing.kind !== "ball").every((t) => t.isLesson)).toBe(true);
    }
  });

  it("스무 번째 공 → 어느 판이든 같은 줄에 놓인다", () => {
    const at = new Set<number>();
    for (let seed = 1; seed <= 60; seed += 1) {
      const balls = longCourse(seed).filter((thing) => thing.kind === "ball");
      const row = Math.round(balls[WALKIES_GOAL.count - 1].s / 4);
      at.add(row);
    }
    expect(at.size).toBe(1);
  });

  it("공을 떨어뜨린다 → 다음 공의 몫이 그만큼 늦게 생기고, 많이 떨어뜨려도 끝없이 밀리지는 않는다", () => {
    const course = createCourse(seeded(1));
    course.out = 6;
    setBack(course, 2);
    expect(course.out).toBe(4);
    expect(course.debt).toBe(12);
    for (let i = 0; i < 20; i += 1) setBack(course, 2);
    expect(course.debt).toBe(36);
  });

  it("스무 번째 공까지 내내 폭주해도 → 30초가 넘는다", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const balls = longCourse(seed).filter((thing) => thing.kind === "ball");
      const last = balls[WALKIES_GOAL.count - 1];
      expect(ballBudget(last.s + 2)).toBeGreaterThanOrEqual(WALKIES_GOAL.count);
      let s = 0,
        time = 0;
      // 자석이 끌어오는 거리(5m)만큼은 먼저 줍는다
      while (s < last.s - 5) {
        s += maxSpeed(time) * 0.01;
        time += 0.01;
      }
      expect(time).toBeGreaterThan(31);
    }
  });
});

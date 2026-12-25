import { describe, expect, it } from "vitest";

import { WALKIES_GOAL } from "../goal";
import type { Thing } from "./course";
import { ballBudget, createCourse, isBlock, layCourse } from "./course";
import { LANES } from "./rules";
import { maxSpeed } from "./run";
import { seeded } from "./seeded";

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

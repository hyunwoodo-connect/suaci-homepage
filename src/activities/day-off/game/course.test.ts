import { describe, expect, it } from "vitest";

import { clearanceOf, createCourse, extendCourse, pathAt, trimCourse } from "./course";
import { BODY, BUMP, CEIL, FLOOR, GOLD_WORTH, STEP, TOP_SPEED } from "./rules";
import { DAY_OFF_GOAL } from "../goal";

/** 한 판에 넉넉한 길이(m) */
const LONG = 900;

const SEEDS = [1, 2, 3, 40, 500, 6000, 70000];

function laid(until = LONG, seed = 1) {
  const course = createCourse(seed);
  extendCourse(course, until);
  return course;
}

describe("길", () => {
  it("같은 씨앗 → 같은 길, 다른 씨앗 → 다른 길(할 때마다 새 길이다)", () => {
    const one = laid(LONG, 7),
      same = laid(LONG, 7),
      other = laid(LONG, 8);
    expect(one.stamps).toEqual(same.stamps);
    expect(one.pests).toEqual(same.pests);
    expect(one.stamps).not.toEqual(other.stamps);
  });

  it("조금씩 놓아도 한 번에 놓아도 같다", () => {
    const whole = laid(),
      pieces = createCourse(1);
    for (let until = 40; until <= LONG; until += 35) extendCourse(pieces, until);
    extendCourse(pieces, LONG);
    const shared = Math.min(whole.stamps.length, pieces.stamps.length);
    expect(shared).toBeGreaterThan(200);
    expect(pieces.stamps.slice(0, shared)).toEqual(whole.stamps.slice(0, shared));
  });

  it("길은 바닥과 천장에서 떨어져 있다 — 미끄러지기만 해서는 모을 수 없다", () => {
    const course = laid();
    for (let x = 0; x < LONG; x += 0.5) {
      const y = pathAt(course, x);
      expect(y).toBeGreaterThan(FLOOR + BODY + 1.4);
      expect(y).toBeLessThan(CEIL - BODY - 1.4);
    }
  });

  it("길 위의 도장은 길을 따라 한 칸씩 놓인다", () => {
    const onPath = laid().stamps.filter((stamp) => !stamp.isOff),
      course = laid();
    for (const stamp of onPath) expect(stamp.y).toBeCloseTo(pathAt(course, stamp.x), 5);
    for (let i = 1; i < onPath.length; i += 1) {
      const gap = onPath[i].x - onPath[i - 1].x;
      expect(gap).toBeGreaterThanOrEqual(STEP - 1e-6);
      // 가락 사이의 쉼은 한 칸이다
      expect(gap).toBeLessThanOrEqual(STEP * 2 + 1e-6);
    }
  });

  it("회사의 것은 모두 길에서 비켜 있다 — 길만 따라가면 부딪히지 않는다", () => {
    for (const seed of SEEDS) {
      const course = laid(LONG, seed);
      expect(course.pests.length).toBeGreaterThan(25);
      for (const pest of course.pests)
        expect(clearanceOf(course, pest.x, pest.y)).toBeGreaterThan(BUMP + 0.4);
    }
  });

  it("첫머리에는 회사의 것이 없다", () => {
    const first = laid().pests[0];
    expect(first.x).toBeGreaterThan(20);
  });

  it("세 가지가 다 나온다", () => {
    const kinds = new Set(laid().pests.map((pest) => pest.kind));
    expect([...kinds].sort()).toEqual(["chat", "docs", "invite"]);
  });

  it("30초 안에는 깰 수 없다: 길 밖의 금빛까지 하나도 빠짐없이 모으며 가장 빠르게 날아도", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      let sum = 0,
        reachedAt = Infinity;
      for (const stamp of laid(LONG, seed).stamps) {
        sum += stamp.isGold ? GOLD_WORTH : 1;
        if (sum >= DAY_OFF_GOAL.count) {
          reachedAt = stamp.x;
          break;
        }
      }
      expect(reachedAt / TOP_SPEED).toBeGreaterThanOrEqual(30);
    }
  });

  it("지나간 것을 버려도 앞의 것은 그대로다", () => {
    const course = laid(400),
      ahead = course.stamps.filter((stamp) => stamp.x >= 200);
    trimCourse(course, 200);
    expect(course.stamps).toEqual(ahead);
    expect(pathAt(course, 250)).toBeCloseTo(pathAt(laid(400), 250), 6);
  });
});

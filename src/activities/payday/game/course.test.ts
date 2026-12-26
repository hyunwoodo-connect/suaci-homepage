import { describe, expect, it } from "vitest";

import type { Drop } from "./course";
import { extendCourse, startCourse } from "./course";
import { pathAt } from "./fair";
import { BONUS_FIRST, BONUS_SECONDS, HAZARD_LANE, KINDS, LANE } from "./rules";

/** seconds 초까지의 길 */
function dropsOf(seed: number, seconds: number): Drop[] {
  const course = startCourse(seed);
  extendCourse(course, seconds);
  return [...course.drops, ...course.trail.map((spot) => ({ kind: "coin" as const, ...spot }))];
}

describe("course", () => {
  it("같은 씨앗 → 같은 길, 다른 씨앗 → 다른 길", () => {
    const one = startCourse(42),
      same = startCourse(42),
      other = startCourse(43);
    for (const course of [one, same, other]) extendCourse(course, 40);
    expect(one.drops).toEqual(same.drops);
    expect(one.drops).not.toEqual(other.drops);
  });

  it("처음 6초는 동전뿐이다 — 첫 고지서는 길을 한 번 따라가 본 뒤에 온다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const course = startCourse(seed);
      extendCourse(course, 20);
      const early = course.drops.filter((drop) => drop.at < 6);
      expect(early.every((drop) => drop.kind === "coin")).toBe(true);
      expect(early.length).toBeGreaterThanOrEqual(8);
    }
  });

  it("받을 것은 받는 사람이 갈 수 있는 폭 안에, 피할 것은 화면 안에 떨어진다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const course = startCourse(seed);
      extendCourse(course, 90);
      for (const drop of course.drops) {
        const limit = KINDS[drop.kind].isBad ? HAZARD_LANE : LANE;
        expect(Math.abs(drop.x)).toBeLessThanOrEqual(limit + 1e-6);
      }
    }
  });

  it("피할 것은 놓는 그때 아는 길에서 한 몸 넘게 떨어져 있다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const course = startCourse(seed);
      let checked = 0;
      for (let until = 5; until <= 90; until += 0.5) {
        extendCourse(course, until);
        for (const drop of course.drops.slice(checked)) {
          if (!KINDS[drop.kind].isBad) continue;
          const off = Math.abs(drop.x - pathAt(course, drop.at));
          expect(off).toBeGreaterThanOrEqual(0.6);
        }
        checked = course.drops.length;
      }
    }
  });

  it("어려워질수록 피할 것이 늘지만 받을 것이 더 많다", () => {
    const course = startCourse(9);
    extendCourse(course, 80);
    const badIn = (from: number, to: number): number =>
      course.drops.filter((drop) => KINDS[drop.kind].isBad && drop.at >= from && drop.at < to)
        .length;
    const goodIn = (from: number, to: number): number =>
      course.drops.filter((drop) => !KINDS[drop.kind].isBad && drop.at >= from && drop.at < to)
        .length;
    expect(badIn(50, 70)).toBeGreaterThan(badIn(6, 26));
    expect(goodIn(50, 70)).toBeGreaterThan(badIn(50, 70));
  });

  it("보너스 타임에는 동전만 쏟아지고 금화로 끝난다", () => {
    const course = startCourse(3);
    extendCourse(course, 30);
    const { bonusFrom, bonusTo } = course;
    expect(bonusFrom).toBeGreaterThanOrEqual(BONUS_FIRST - 3);
    expect(bonusFrom).toBeLessThan(BONUS_FIRST + 6);
    const inside = course.drops.filter((drop) => drop.at > bonusFrom + 0.7 && drop.at <= bonusTo);
    expect(inside.some((drop) => KINDS[drop.kind].isBad)).toBe(false);
    expect(inside.length).toBeGreaterThan(BONUS_SECONDS * 4);
    expect(inside[inside.length - 1].kind).toBe("gold");
  });

  it("한 판에 금화·지폐·자석·구독료·봉투가 모두 나온다", () => {
    const kinds = new Set(dropsOf(6, 80).map((drop) => drop.kind));
    expect([...kinds].sort()).toEqual(["bill", "coin", "gift", "gold", "magnet", "note", "sub"]);
  });

  it("덤은 길이 멈춘 틈의 한가운데에, 길에서 0.85m 옆에 놓이고 그 바깥에 고지서가 붙는다", () => {
    let seen = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      const course = startCourse(seed);
      let checked = 0;
      for (let until = 5; until <= 60; until += 0.5) {
        extendCourse(course, until);
        const fresh = course.drops.slice(checked);
        checked = course.drops.length;
        for (const bait of fresh) {
          if (!bait.isBait) continue;
          seen += 1;
          const path = pathAt(course, bait.at),
            side = Math.sign(bait.x - path);
          // 틈의 앞뒤 0.25초 동안 길은 제자리다 — 다녀올 시간이 있다
          expect(pathAt(course, bait.at - 0.25)).toBeCloseTo(path, 5);
          expect(pathAt(course, bait.at + 0.25)).toBeCloseTo(path, 5);
          expect(Math.abs(bait.x - path)).toBeCloseTo(0.85, 5);
          const edge = fresh.find((drop) => drop.kind === "bill" && drop.at === bait.at);
          expect(edge?.x).toBeCloseTo(bait.x + side * 0.64, 5);
          // 다녀오는 동안 다른 피할 것은 떨어지지 않는다
          const others = course.drops.filter(
            (drop) => KINDS[drop.kind].isBad && drop !== edge && Math.abs(drop.at - bait.at) < 0.7,
          );
          expect(others).toHaveLength(0);
        }
      }
    }
    expect(seen).toBeGreaterThan(40);
  });

  it("빠르기(tempo)가 낮으면 같은 시간에 더 많이 놓인다", () => {
    const slow = startCourse(4),
      fast = startCourse(4);
    fast.tempo = 0.5;
    extendCourse(slow, 30);
    extendCourse(fast, 30);
    expect(fast.laid).toBeGreaterThan(slow.laid * 1.4);
  });

  it("기둥은 잇달아 오지 않는다 — 길은 한자리에 7초 넘게 머물지 않는다", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const course = startCourse(seed);
      extendCourse(course, 45);
      const goods = course.drops.filter((drop) => !KINDS[drop.kind].isBad && !drop.isBait);
      goods.sort((a, b) => a.at - b.at);
      let since = goods[0];
      for (const drop of goods) {
        if (Math.abs(drop.x - since.x) > 0.4) since = drop;
        expect(drop.at - since.at).toBeLessThan(7);
      }
    }
  });
});

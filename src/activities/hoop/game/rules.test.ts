import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TURNS } from "../goal";
import type { Happening } from "./rules";
import { BRINK, DROOP, FLIGHT, MOST, Round } from "./rules";
import type { Skill } from "./testing";
import { playBlind, playWith } from "./testing";

const DT = 1 / 60;
const MACHINE: Skill = { greed: 5, notice: 0.9, react: 0.12, jitter: 0, wrong: 0, lapse: 0 },
  GOOD: Skill = { greed: 5, notice: 0.55, react: 0.6, jitter: 0.12, wrong: 0.03, lapse: 0.03 },
  PLAIN: Skill = { greed: 4, notice: 0.42, react: 0.85, jitter: 0.25, wrong: 0.1, lapse: 0.1 },
  CLUMSY: Skill = { greed: 3, notice: 0.36, react: 1.05, jitter: 0.4, wrong: 0.15, lapse: 0.14 };
const SEEDS = Array.from({ length: 41 }, (_, i) => i + 1);

const played = (skill: Skill) => SEEDS.map((seed) => playWith(seed, skill));
const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

function begun(seed = 1): Round {
  const round = new Round(seeded(seed));
  round.begin(1);
  return round;
}

function wait(round: Round, seconds: number): Happening[] {
  const events: Happening[] = [];
  for (let clock = 0; clock < seconds; clock += DT) events.push(...round.advance(DT));
  return events;
}

/** 허리의 후프를 계속 살리며 기다린다 */
function keepUp(round: Round, seconds: number) {
  for (let clock = 0; clock < seconds; clock += 0.5) {
    wait(round, 0.5);
    for (const { slot, way } of round.hoops) round.flick(slot, way, 1);
  }
}

describe("Round", () => {
  it("첫 쓸기 → 하나가 돌고 그만 둬도 벌 없이 몇 바퀴를 센다", () => {
    const round = begun();
    wait(round, 3);
    expect(round.spinning).toBe(1);
    expect(round.turns).toBeGreaterThan(2);
  });

  it("쓸어 주지 않는다 → 처지고(세지 않는다) 떨어진다", () => {
    const round = begun(),
      events = wait(round, 8),
      drooped = events.findIndex((each) => each.type === "droop"),
      later = events.slice(drooped + 1).map((each) => each.type);
    expect(drooped).toBeGreaterThan(-1);
    expect(later).toContain("drop");
    expect(later).not.toContain("turn");
    expect(round.misses).toBe(1);
    expect(round.combo).toBe(0);
  });

  it("돌던 쪽으로 쓴다 → 다시 쌩쌩하다, 거의 떨어질 때면 save", () => {
    const round = begun();
    while (round.hoops[0].vigor > DROOP - 0.05) round.advance(DT);
    expect(round.flick("waist", 1, 0.5)).toBe("good");
    expect(round.spinning).toBe(1);
    while (round.hoops[0].vigor > BRINK - 0.02) round.advance(DT);
    expect(round.flick("waist", 1, 0.5)).toBe("save");
  });

  it("거꾸로 쓴다 → 힘을 잃고 잠깐 엉켜 바로는 살지 못한다", () => {
    const round = begun(),
      [hoop] = round.hoops,
      before = hoop.vigor;
    expect(round.flick("waist", -1, 1)).toBe("wrong");
    expect(hoop.vigor).toBeLessThan(before);
    expect(round.slips).toBe(1);
    expect(round.flick("waist", 1, 1)).toBe("jammed");
    wait(round, 0.4);
    expect(round.flick("waist", 1, 1)).toBe("good");
  });

  it("고양이에게 받는다 → 처진 채로 걸려 쓸어야 센다", () => {
    const round = begun();
    expect(round.toss()).toBe(false);
    keepUp(round, 3);
    expect(round.toss()).toBe(true);
    expect(round.hoops[1].slot).toBe("knees");
    wait(round, FLIGHT + 0.1);
    expect(round.spinning).toBe(1);
    round.flick("knees", round.hoops[1].way, 1);
    expect(round.spinning).toBe(2);
  });

  it("여럿이 돈다 → 그만큼 빨리 찬다, 다섯까지만 건다", () => {
    const one = begun(),
      many = begun();
    keepUp(one, 10);
    for (let i = 0; i < 12; i += 1) {
      keepUp(many, 2);
      many.toss();
    }
    expect(many.hoops).toHaveLength(MOST);
    expect(many.next).toBeNull();
    keepUp(one, 14);
    const from = [one.turns, many.turns];
    keepUp(one, 2);
    keepUp(many, 2);
    expect((many.turns - from[1]) / (one.turns - from[0])).toBeCloseTo(MOST, 0);
  });

  it("다 떨어뜨린다 → 고양이가 알아서 던져 주지만 쓸지 않으면 세지 않는다", () => {
    const round = begun(),
      before = wait(round, 8).length,
      { turns } = round,
      events = wait(round, 20);
    expect(before).toBeGreaterThan(0);
    expect(events.some((each) => each.type === "toss")).toBe(true);
    expect(round.turns).toBe(turns);
  });

  it("백 바퀴 → 깨고 더는 움직이지 않는다", () => {
    const round = begun();
    round.turns = TURNS - 0.01;
    expect(wait(round, 0.5).map((each) => each.type)).toContain("clear");
    expect(round.advance(DT)).toEqual([]);
  });
});

describe("난이도", () => {
  it("한 번도 안 틀리는 기계 → 30초를 넘는다", () => {
    for (const { seconds, misses } of played(MACHINE)) {
      expect(misses).toBe(0);
      expect(seconds).toBeGreaterThan(30);
    }
  });

  it("잘하는 손 → 가운데값 40~60초", () => {
    const seconds = middle(played(GOOD).map((each) => each.seconds));
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(60);
  });

  it("보통 손 → 가운데값 55~85초, 여러 번 떨어뜨린다", () => {
    const rounds = played(PLAIN),
      seconds = middle(rounds.map((each) => each.seconds));
    expect(seconds).toBeGreaterThan(55);
    expect(seconds).toBeLessThan(85);
    expect(middle(rounds.map((each) => each.misses))).toBeGreaterThanOrEqual(3);
  });

  it("서툰 손 → 어느 판이든 130초 안", () => {
    for (const { seconds } of played(CLUMSY)) expect(seconds).toBeLessThan(130);
  });

  it("욕심낸 손 → 하나만 거는 손보다 훨씬 빠르다", () => {
    const shy = middle(played({ ...PLAIN, greed: 1 }).map((each) => each.seconds)),
      bold = middle(played(PLAIN).map((each) => each.seconds));
    expect(bold).toBeLessThan(shy * 0.6);
  });

  it("아무 데나 아무 쪽으로 쓰는 손 → 30초 안에 못 깨고 보통 손보다 늦다", () => {
    const plain = middle(played(PLAIN).map((each) => each.seconds));
    for (const every of [0.25, 0.5, 1]) {
      const seconds = SEEDS.map((seed) => playBlind(seed, every, 300));
      expect(Math.min(...seconds)).toBeGreaterThan(30);
      expect(middle(seconds)).toBeGreaterThan(plain);
    }
  });
});

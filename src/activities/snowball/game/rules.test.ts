import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { THIN } from "./field";
import { distance } from "./math";
import { Round } from "./rules";
import type { Skill } from "./testing";
import { Hand, play, run, SKILLS } from "./testing";
import { EDGE, isMelting, layTown } from "./town";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const DT = 1 / 60;

// 솜씨별로 스물네 판을 깨 본 기록: 가장 빠른 · 가운데 · 가장 느린 시간과 가운데 실수
function times(skill: Skill) {
  const all = SEEDS.map((seed) => play(seed, skill)),
    seconds = all.map((one) => one.seconds).sort((a, b) => a - b),
    misses = all.map((one) => one.misses).sort((a, b) => a - b),
    middle = Math.floor(SEEDS.length / 2);
  return {
    least: seconds[0],
    middle: seconds[middle],
    most: seconds[SEEDS.length - 1],
    misses: misses[middle],
    isAllClear: all.every((one) => Number.isFinite(one.seconds)),
  };
}

// 한쪽으로만 끈다
function pull(round: Round, seconds: number, x: number, z: number) {
  const news = [];
  for (let t = 0; t < seconds; t += DT) news.push(...round.step(DT, x, z));
  return news;
}

describe("난이도", () => {
  const good = times(SKILLS.good),
    usual = times(SKILLS.usual),
    poor = times(SKILLS.poor);

  it("잘하는 손 → 30초보다 빨리 깨지 못하고, 가운데 40~60초에 실수가 거의 없다", () => {
    expect(good.isAllClear).toBe(true);
    expect(good.least).toBeGreaterThan(30);
    expect(good.middle).toBeGreaterThan(40);
    expect(good.middle).toBeLessThan(60);
    expect(good.misses).toBeLessThanOrEqual(1);
  });

  it("보통 손 → 가운데 55~85초에 실수를 몇 번 한다", () => {
    expect(usual.isAllClear).toBe(true);
    expect(usual.middle).toBeGreaterThan(55);
    expect(usual.middle).toBeLessThan(85);
    expect(usual.misses).toBeGreaterThanOrEqual(2);
  });

  it("서툰 손 → 그래도 늘 130초 안에 깬다", () => {
    expect(poor.isAllClear).toBe(true);
    expect(poor.most).toBeLessThan(130);
    expect(poor.middle).toBeGreaterThan(usual.middle);
  });
});

describe("아무렇게나 하는 손", () => {
  it("가만히 있는다 → 눈덩이가 움직이지 않는다", () => {
    const round = new Round(seeded(3)),
      { x, z } = round.ball;
    pull(round, 10, 0, 0);
    expect(round.ball.x).toBe(x);
    expect(round.ball.z).toBe(z);
    expect(round.placed + round.stage).toBe(0);
  });

  it.each(SEEDS)("판 %i: 아무 쪽으로나 휘젓는다 → 30초 안에 깨지 못한다", (seed) => {
    const round = new Round(seeded(seed)),
      rng = seeded(seed + 100);
    let x = 0,
      z = 0,
      wait = 0;
    run(round, 30, (dt) => {
      wait -= dt;
      if (wait <= 0) {
        const turn = rng() * Math.PI * 2;
        wait = 0.1 + rng() * 0.5;
        x = Math.cos(turn);
        z = Math.sin(turn);
      }
      return { x, z };
    });
    expect(round.isClear).toBe(false);
    expect(round.stage).toBeLessThan(2);
  });

  it.each(SEEDS)("판 %i: 한쪽으로만 끌고 있는다 → 눈사람 하나도 다 서지 않는다", (seed) => {
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const round = new Round(seeded(seed));
      pull(round, 30, x, z);
      expect(round.stage).toBe(0);
    }
  });
});

describe("Round", () => {
  it.each(SEEDS)("판 %i: 첫 자리로 곧게 굴린다 → 몸통이 맞아 올라간다", (seed) => {
    const round = new Round(seeded(seed)),
      { ball, site } = round,
      far = distance(ball, site),
      wayX = (site.x - ball.x) / far,
      wayZ = (site.z - ball.z) / far;
    for (let t = 0; t < 6 && round.placed === 0; t += DT) round.step(DT, wayX, wayZ);
    expect(round.placed).toBe(1);
    expect(round.misses).toBe(0);
  });

  it("이미 굴린 길을 다시 굴린다 → 커지지 않는다", () => {
    const round = new Round(seeded(2));
    pull(round, 1, 1, 0);
    pull(round, 1.2, -1, 0);
    const before = round.ball.r;
    pull(round, 0.6, 1, 0);
    expect(round.ball.r).toBeCloseTo(before, 2);
  });

  it("작은 채로 자리에 닿는다 → TOO SMALL 로 튕기고 실수가 는다", () => {
    const round = new Round(seeded(5)),
      { ball, site } = round;
    // 자리 바로 앞의 다져진 데에서 출발한다: 클 틈이 없다
    ball.x = site.x;
    ball.z = site.z + 1.9;
    ball.r = 0.4;
    const news = pull(round, 1.5, 0, -1),
      wrong = news.find((one) => one.type === "wrong");
    expect(wrong).toEqual({ type: "wrong", isBig: false });
    expect(round.misses).toBe(1);
    expect(round.placed).toBe(0);
  });

  it("너무 커진다 → TOO BIG 이 뜨고, 길에서 녹이면 다시 맞는다", () => {
    const round = new Round(seeded(5)),
      { ball, town } = round;
    ball.r = round.band.high - 0.005;
    const news = pull(round, 1, 1, 0);
    expect(news.some((one) => one.type === "over")).toBe(true);
    expect(round.size).toBe(1);
    ball.x = 0;
    ball.z = town.road.z;
    ball.vx = 0;
    ball.vz = 0;
    for (let t = 0; t < 20 && round.size > 0; t += DT) round.step(DT, 0, 0);
    expect(round.isMelting).toBe(true);
    expect(round.size).toBe(0);
  });

  it("눈사람 셋을 다 세운다 → 주운 것은 모두 눈사람이 걸친다", () => {
    const round = new Round(seeded(7));
    const hand = new Hand(SKILLS.good, seeded(70));
    run(round, 240, (dt) => hand.steer(round, dt));
    const taken = round.town.wears.filter((wear) => wear.isTaken).length,
      worn = round.worn.reduce((sum, each) => sum + each.length, 0);
    expect(round.isClear).toBe(true);
    expect(round.built.every((sizes) => sizes.length === 2)).toBe(true);
    expect(taken).toBeGreaterThan(0);
    expect(worn).toBeLessThanOrEqual(taken);
  });
});

describe("layTown", () => {
  it.each(SEEDS)("판 %i: 자리 셋이 마당 안에 떨어져 있고, 시작은 눈 위다", (seed) => {
    const town = layTown(seeded(seed)),
      round = new Round(seeded(seed)),
      [first, second, third] = town.sites;
    expect(town.sites).toHaveLength(3);
    for (const site of town.sites) {
      expect(Math.abs(site.x)).toBeLessThan(EDGE.x - 1);
      expect(Math.abs(site.z)).toBeLessThan(EDGE.z - 1);
      expect(isMelting(town, site.x, site.z)).toBe(false);
    }
    expect(distance(first, second)).toBeGreaterThan(5);
    expect(distance(second, third)).toBeGreaterThan(5);
    expect(isMelting(town, town.start.x, town.start.z)).toBe(false);
    expect(round.field.at(town.start.x, town.start.z - 1.5)).toBeGreaterThan(THIN);
  });

  it("판마다 마당이 다르다", () => {
    const one = layTown(seeded(1)),
      other = layTown(seeded(2));
    expect(one.patches).not.toEqual(other.patches);
  });
});

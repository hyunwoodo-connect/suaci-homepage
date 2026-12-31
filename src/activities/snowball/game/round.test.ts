import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { HOP, Round, SMALLEST } from "./round";
import type { Skill } from "./testing";
import { play, run, SKILLS } from "./testing";
import { blockGap, layTown } from "./town";

const SEEDS = Array.from({ length: 36 }, (_, i) => i + 1);
const DT = 1 / 60;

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
  };
}

describe("Round", () => {
  it("손 셋 → 모든 판이 깨지고 기록이 갈린다", () => {
    const good = times(SKILLS.good),
      usual = times(SKILLS.usual),
      poor = times(SKILLS.poor);
    if (process.env.SHOW) console.log(JSON.stringify({ good, usual, poor }));
    expect(good.least).toBeGreaterThan(30);
    expect(usual.least).toBeGreaterThan(30);
    expect(good.middle).toBeGreaterThan(38);
    expect(good.middle).toBeLessThan(52);
    expect(usual.middle).toBeGreaterThan(good.middle + 5);
    expect(usual.middle).toBeLessThan(75);
    expect(poor.middle).toBeGreaterThan(75);
    expect(usual.misses).toBeGreaterThanOrEqual(3);
    expect(poor.middle).toBeGreaterThan(good.middle * 1.45);
    for (const hand of [good, usual, poor]) expect(hand.most).toBeLessThan(135);
  }, 60000);

  it("같은 솜씨 → 동네가 달라도 걸리는 시간이 비슷하다", () => {
    const middles = SEEDS.slice(0, 8).map((seed) => {
      const runs = Array.from({ length: 5 }, (_, i) => play(seed, SKILLS.good, 240, i * 100));
      return runs.map((one) => one.seconds).sort((a, b) => a - b)[3];
    });
    const sorted = middles.sort((a, b) => a - b),
      spread = sorted[14] - sorted[1];
    expect(spread).toBeLessThan(11);
  }, 60000);

  it("잘하는 손의 가장 느린 판 → 서툰 손의 가운데값보다 빠르다", () => {
    const every = (skill: Skill) =>
      [0].flatMap((shift) => SEEDS.map((seed) => play(seed, skill, 240, shift).seconds));
    const good = every(SKILLS.good),
      poor = every(SKILLS.poor).sort((a, b) => a - b),
      slowest = Math.max(...good),
      middle = poor[Math.floor(poor.length / 2)];
    if (process.env.SHOW) console.log("G", slowest, middle);
    expect(slowest).toBeLessThan(middle);
  }, 60000);

  it("첫 자리로 곧장 굴리면 → 크기가 맞아 한 번에 올라간다", () => {
    for (const seed of SEEDS) {
      const round = new Round(seeded(seed)),
        news: string[] = [];
      while (round.clock < 6 && !round.leap) {
        const { ball, site } = round,
          x = site.x - ball.x,
          z = site.z - ball.z;
        for (const one of round.step(DT, x, z)) news.push(one.type);
      }
      expect(news).toContain("place");
      expect(news).not.toContain("wrong");
    }
  });

  it("보지 않는 손(가만히·한쪽·번갈아·빙글빙글·마구) → 못 깬다", () => {
    const still = { x: 0, z: 0 };
    for (const seed of SEEDS.slice(0, 12)) {
      const rand = seeded(seed + 70);
      let mash = still,
        next = 0;
      const blind: ((dt: number, clock: number) => { x: number; z: number })[] = [
        () => still,
        () => ({ x: 0.7, z: -0.7 }),
        (_, clock) => ({ x: Math.floor(clock * 2) % 2 ? 1 : -1, z: 0 }),
        (_, clock) => ({ x: Math.cos(clock * 1.3), z: Math.sin(clock * 1.3) }),
        (_, clock) => {
          if (clock < next) return mash;
          const angle = rand() * Math.PI * 2;
          next = clock + 0.3;
          mash = { x: Math.cos(angle), z: Math.sin(angle) };
          return mash;
        },
      ];
      for (const steer of blind) {
        const round = new Round(seeded(seed));
        expect(run(round, 120, steer).seconds).toBe(Infinity);
      }
    }
  }, 60000);

  it("씨앗이 다르면 → 자리와 바라는 크기가 다르다", () => {
    const seen = SEEDS.map((seed) => JSON.stringify(layTown(seeded(seed)).sites));
    expect(new Set(seen).size).toBe(SEEDS.length);
  });

  it("어느 동네든 → 눈사람 자리는 비어 있고 녹는 데와 붙을 것이 있다", () => {
    for (const seed of SEEDS) {
      const town = layTown(seeded(seed));
      expect(town.sites).toHaveLength(3);
      for (const site of town.sites)
        for (const block of town.blocks)
          expect(blockGap(block, site.x, site.z)).toBeGreaterThan(2.9);
      expect(town.sunny.filter((one) => one.kind === "sun").length).toBeGreaterThan(0);
      expect(town.things.length).toBeGreaterThan(8);
    }
  });

  it("같은 길을 다시 구르면 → 거의 커지지 않는다", () => {
    const round = new Round(seeded(3)),
      { ball, field } = round;
    field.scoop(ball.x, ball.z, 3);
    const before = ball.r;
    for (let i = 0; i < 20; i += 1) round.step(DT, 1, 0);
    expect(ball.r - before).toBeLessThan(0.01);
  });

  it("너무 크거나 작으면 → 자리에 올라가지 않고 알린다", () => {
    const round = new Round(seeded(4)),
      { ball, site } = round;
    ball.x = site.x + 1.6;
    ball.z = site.z;
    ball.r = 1.2;
    const news = round.step(DT, 0, 0);
    expect(news).toContainEqual({ type: "wrong", isBig: true });
    expect(round.leap).toBeNull();
  });

  it("맞는 크기로 닿으면 → 올라가고 새 눈덩이로 건너뛴다", () => {
    const round = new Round(seeded(4)),
      { ball, site, wish } = round;
    ball.x = site.x + 1.5;
    ball.z = site.z;
    ball.r = wish.r;
    const news = round.step(DT, 0, 0);
    expect(news[0]).toMatchObject({ type: "place", isExact: true, isDone: true });
    for (let t = 0; t < HOP + 0.1; t += DT) round.step(DT, 0, 0);
    expect(round.stage).toBe(1);
    expect(ball.r).toBe(SMALLEST);
  });
});

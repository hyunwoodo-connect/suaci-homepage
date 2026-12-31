import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TARGET } from "../goal";
import { CHUTE, Crane, HALF, ROOM } from "./rules";
import type { Hand } from "./testing";
import { HANDS, masher, play, player, swiper } from "./testing";

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** 씨앗마다 한 판씩 놀아 걸린 초를 짧은 차례로 */
function timesOf(make: () => Hand, limit = 300): { times: number[]; misses: number[] } {
  const rounds = SEEDS.map((seed) => {
    const crane = new Crane(seeded(seed));
    return { time: play(crane, make(), seeded(seed + 999), limit), crane };
  });
  const sorted = (values: number[]) => values.sort((a, b) => a - b);
  return {
    times: sorted(rounds.map(({ time }) => time)),
    misses: sorted(rounds.map(({ crane }) => crane.misses)),
  };
}
const spread = (values: number[]) => ({
  min: values[0],
  middle: values[Math.floor(values.length / 2)],
  late: values[Math.floor(values.length * 0.9)],
  max: values[values.length - 1],
});
/** 그 꼼수로 limit 초 안에 깬 판의 수 */
function clears(make: () => Hand, limit: number): number {
  return timesOf(make, limit).times.filter((time) => time < limit).length;
}
/** dt 씩 seconds 초를 보낸다 */
function wait(crane: Crane, seconds: number, aim: number) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 120) out.push(...crane.advance(1 / 120, aim));
  return out;
}

describe("인형 뽑기의 손", () => {
  it("잘하는 손 → 30초를 넘고 가운데가 45~60초", () => {
    const { min, middle, max } = spread(timesOf(() => player(HANDS.good)).times);
    console.info("good", min, middle, max);
    expect(min).toBeGreaterThan(30);
    expect(middle).toBeGreaterThan(45);
    expect(max).toBeLessThan(80);
    expect(middle).toBeLessThan(60);
  });

  it("보통 손 → 가운데가 50~75초이고 한 판에 여러 번 놓친다", () => {
    const { times, misses } = timesOf(() => player(HANDS.fair)),
      { min, middle, max } = spread(times);
    console.info("fair", min, middle, max, misses[20]);
    expect(middle).toBeGreaterThan(50);
    expect(middle).toBeLessThan(75);
    expect(spread(misses).middle).toBeGreaterThanOrEqual(3);
  });

  it("서툰 손 → 모두 110초 안에 깬다", () => {
    const { min, middle, late, max } = spread(timesOf(() => player(HANDS.poor)).times);
    console.info("poor", min, middle, late, max);
    expect(max).toBeLessThan(110);
  });

  it("손을 놓고 있으면 → 아무 일도 없다", () => {
    expect(clears(() => () => ({ aim: 0, isLetGo: false }), 130)).toBe(0);
  });

  it("끝에서 끝까지 번갈아 끌고 놓으면 → 거의 못 깬다", () => {
    for (const round of [0.15, 0.4, 0.8, 1.2, 1.8, 2.2, 2.6, 3])
      expect(clears(() => swiper(round), 130)).toBeLessThanOrEqual(2);
  });

  it("마구 끌고 놓으면 → 거의 못 깬다", () => {
    const counts = [0.15, 0.4, 0.8, 1.2, 1.8, 2.4].map((round) => clears(() => masher(round), 130));
    console.info("mash", counts);
    expect(Math.max(...counts)).toBeLessThanOrEqual(2);
  });
});

describe("Crane", () => {
  it("더미의 앞줄과 뒷줄 → 옆 인형과 뚫지 않게 떨어져 있고, 첫 배달 전에는 선인장이 없다", () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const crane = new Crane(seeded(seed)),
        hand = player(HANDS.fair),
        rng = seeded(seed);
      while (!crane.isClear && crane.time < 200) {
        const { aim, isLetGo } = hand(crane, rng, 1 / 120);
        crane.advance(1 / 120, aim);
        if (isLetGo) crane.release();
        if (crane.score === 0) expect(crane.toys.some(({ kind }) => kind === "cactus")).toBe(false);
        for (const a of crane.toys)
          for (const b of crane.toys) {
            if (a.id >= b.id || a.seat % 2 !== b.seat % 2) continue;
            const off = Math.abs(crane.xOf(a) - crane.xOf(b));
            expect(Math.min(off, 1.95 - off)).toBeGreaterThan(HALF[a.kind] + HALF[b.kind] - 0.02);
          }
      }
    }
  });

  it("선인장 → 언제나 하나를 넘지 않고, 큰 것은 더미와 품을 합쳐 하나다", () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const crane = new Crane(seeded(seed)),
        hand = player(HANDS.poor),
        rng = seeded(seed);
      while (!crane.isClear && crane.time < 200) {
        const { aim, isLetGo } = hand(crane, rng, 1 / 120);
        crane.advance(1 / 120, aim);
        if (isLetGo) crane.release();
        const many = (kind: string) =>
          [...crane.toys, ...crane.held].filter((toy) => toy.kind === kind).length;
        expect(many("cactus")).toBeLessThanOrEqual(1);
        expect(many("big")).toBeLessThanOrEqual(1);
      }
    }
  });

  it("다섯 점이 남으면 → 큰 곰 하나만 남고, 그 곰을 넣어야 깬다", () => {
    const crane = new Crane(seeded(2)),
      hand = player(HANDS.good),
      rng = seeded(2);
    let last = "";
    while (!crane.isClear && crane.time < 300) {
      const { aim, isLetGo } = hand(crane, rng, 1 / 120);
      for (const event of crane.advance(1 / 120, aim))
        if (event.type === "in") last = event.toy.kind;
      if (isLetGo) crane.release();
    }
    expect(last).toBe("king");
  });

  it("씨앗이 다르면 → 인형 자리가 다르고, 통이 있는 쪽도 바뀐다", () => {
    const laid = (seed: number) =>
      new Crane(seeded(seed)).toys.map((toy) => `${toy.kind}${toy.seat}`).join();
    expect(new Set(SEEDS.map(laid)).size).toBeGreaterThan(20);
    expect(new Set(SEEDS.map((seed) => new Crane(seeded(seed)).flip)).size).toBe(2);
  });

  it("첫 손짓 → 어디서 놓아도 인형이 붙는다", () => {
    for (const seed of SEEDS)
      for (const aim of [-0.7, 0, 0.15]) {
        const crane = new Crane(seeded(seed));
        wait(crane, 0.9, aim);
        crane.release();
        wait(crane, 1.2, aim);
        expect(crane.held.length).toBeGreaterThan(0);
      }
  });

  it("흔들림을 타서 놓으면 → 가만히 놓을 때보다 멀리 떨어진다", () => {
    const crane = new Crane(seeded(1));
    wait(crane, 2.5, 0);
    const still = crane.aimed().x;
    wait(crane, 0.35, -0.3);
    let far = 0;
    for (let i = 0; i < 200; i += 1) {
      crane.advance(1 / 120, -0.3);
      far = Math.min(far, crane.aimed().x);
    }
    expect(still).toBeCloseTo(0, 1);
    expect(far).toBeLessThan(-0.45);
  });

  it("급하게 흔들면 → 붙은 인형이 떨어지고 MISS 로 센다", () => {
    const crane = new Crane(seeded(3));
    crane.release();
    wait(crane, 2.2, 0);
    const before = crane.held.length;
    for (let i = 0; i < 6; i += 1) wait(crane, 0.9, i % 2 ? 0.4 : -0.7);
    expect(crane.held.length).toBeLessThan(before);
    expect(crane.misses).toBe(before - crane.held.length);
  });

  it("배출구 위에서 놓으면 → 몸은 매달린 채 인형만 들어간다", () => {
    const crane = new Crane(seeded(3));
    crane.release();
    wait(crane, 2.2, 0);
    for (let aim = 0; aim < CHUTE.x; aim += 0.01) wait(crane, 0.03, aim);
    wait(crane, 2, CHUTE.x);
    const held = crane.held.length;
    expect(crane.isLinedUp).toBe(true);
    crane.release();
    expect(crane.phase).toBe("hang");
    wait(crane, 1.2, CHUTE.x);
    expect(crane.score).toBe(held);
  });

  it("품는 수는 늘 자리를 넘지 않고, 점수는 목표에서 멈춘다", () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const crane = new Crane(seeded(seed)),
        hand = player(HANDS.good),
        rng = seeded(seed);
      while (!crane.isClear && crane.time < 300) {
        const { aim, isLetGo } = hand(crane, rng, 1 / 120);
        crane.advance(1 / 120, aim);
        if (isLetGo) crane.release();
        expect(crane.held.length).toBeLessThanOrEqual(ROOM);
      }
      expect(crane.score).toBe(TARGET);
    }
  });
});

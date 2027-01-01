import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { GOAL } from "./kinds";
import type { Sock } from "./rules";
import { MISS_MS, PAIR_MS, Round, STEAL_AT } from "./rules";
import type { Hand, Result } from "./testing/hands";
import { HANDS, looker, MACHINE, masher, play, sockMasher } from "./testing/hands";

const SEEDS = Array.from({ length: 30 }, (_, order) => 1000 + order * 7);

function runs(hand: Hand, limit = 200): Result[] {
  return SEEDS.map((seed) => play(seed, hand, limit));
}

function median(values: number[]): number {
  const sorted = [...values].sort((one, other) => one - other);
  return sorted[sorted.length >> 1];
}

// 바닥에서 같은 무늬 두 짝 / 다른 무늬 두 짝
function pairOn(round: Round): [Sock, Sock] {
  for (const one of round.floor) {
    const mate = round.floor.find((sock) => sock.kind === one.kind && sock.id !== one.id);
    if (mate) return [one, mate];
  }
  throw new Error("바닥에 켤레가 없다");
}

function oddsOn(round: Round): [Sock, Sock] {
  const [one] = round.floor,
    other = round.floor.find((sock) => sock.kind !== one.kind);
  if (!other) throw new Error("다른 무늬가 없다");
  return [one, other];
}

describe("sock-pairs 규칙", () => {
  it("시작 → 네 켤레가 바닥에 있고 한 짝은 내 발에 있다", () => {
    const round = new Round(seeded(1));
    const kinds = new Set(round.floor.map((sock) => sock.kind));
    expect(round.floor).toHaveLength(8);
    expect(kinds.size).toBe(4);
    expect(round.sockOf(round.footId)?.where).toBe("foot");
  });

  it("시작 → 모든 양말에 누를 데가 넉넉히 보인다", () => {
    for (const seed of SEEDS) {
      const round = new Round(seeded(seed));
      for (const sock of round.floor) expect(round.openOf(sock).length).toBeGreaterThanOrEqual(5);
    }
  });

  it("한 짝을 누른다 → 든다. 같은 것을 또 누르면 내려놓는다", () => {
    const round = new Round(seeded(1)),
      [sock] = round.floor;
    expect(round.tap(sock.id, 0)).toEqual([{ type: "pick", id: sock.id }]);
    expect(round.picked).toBe(sock.id);
    expect(round.tap(sock.id, 100)).toEqual([{ type: "drop", id: sock.id }]);
    expect(round.picked).toBeNull();
  });

  it("같은 무늬 둘을 차례로 누른다 → 한 켤레가 서랍에 든다", () => {
    const round = new Round(seeded(1)),
      [one, mate] = pairOn(round);
    round.tap(one.id, 0);
    const [event] = round.tap(mate.id, 300);
    expect(event).toMatchObject({ type: "pair", kind: one.kind, slot: 0, combo: 1 });
    expect(round.count).toBe(1);
    expect(round.floor).toHaveLength(6);
  });

  it("다른 무늬 둘을 누른다 → MISS, 둘 다 남고 손이 잠깐 묶인다", () => {
    const round = new Round(seeded(1)),
      [one, other] = oddsOn(round);
    round.tap(one.id, 0);
    expect(round.tap(other.id, 300)).toEqual([
      { type: "miss", ids: [one.id, other.id], strikes: 1 },
    ]);
    expect(round.floor).toHaveLength(8);
    expect(round.tap(one.id, 300 + MISS_MS - 1)).toEqual([{ type: "blocked" }]);
    expect(round.tap(one.id, 300 + MISS_MS)).toEqual([{ type: "pick", id: one.id }]);
  });

  it("맞춘 뒤 → 새 양말이 쏟아져 바닥이 다시 찬다", () => {
    const round = new Round(seeded(1)),
      [one, mate] = pairOn(round);
    round.tap(one.id, 0);
    round.tap(mate.id, 300);
    const events = round.step(300 + 1000);
    expect(events.some((event) => event.type === "pour")).toBe(true);
    expect(round.floor.length).toBeGreaterThanOrEqual(8);
  });

  it("틀린 것이 쌓인다 → 고양이가 서랍에서 한 켤레를 도로 꺼낸다", () => {
    const round = new Round(seeded(1)),
      [one, mate] = pairOn(round);
    round.tap(one.id, 0);
    round.tap(mate.id, 300);
    let now = 300 + PAIR_MS;
    const seen: string[] = [];
    for (let miss = 0; miss < STEAL_AT; miss += 1) {
      const [odd, other] = oddsOn(round);
      round.tap(odd.id, now);
      round.tap(other.id, now + 10);
      now += MISS_MS + 20;
      for (const event of round.step(now)) seen.push(event.type);
    }
    expect(seen).toContain("steal");
    expect(round.count).toBe(0);
  });

  it("끼어든 고양이를 누른다 → 비키거나 뱉는다", () => {
    const hand = looker(HANDS.good),
      seen = new Set<string>();
    for (const seed of SEEDS.slice(0, 8)) {
      const round = new Round(seeded(seed)),
        rng = seeded(seed);
      let now = 0;
      while (!round.isCleared && now < 150_000) {
        const move = hand(round, now, rng);
        now += Math.max(50, move.wait);
        for (const event of round.step(now)) seen.add(event.type);
        if (move.target === null) continue;
        for (const event of round.tap(move.target, now)) seen.add(event.type);
      }
      expect(round.isCleared).toBe(true);
    }
    expect([...seen]).toEqual(expect.arrayContaining(["sit", "shoo", "snatch", "spit", "clear"]));
  });

  it("판 내내 → 바닥의 모든 양말에 누를 데가 남아 있다", () => {
    const round = new Round(seeded(5)),
      hand = looker(MACHINE),
      rng = seeded(5);
    let now = 0,
      least = Infinity;
    while (!round.isCleared && now < 100_000) {
      const move = hand(round, now, rng);
      now += Math.max(50, move.wait);
      round.step(now);
      if (move.target !== null) round.tap(move.target, now);
      const under = round.cat.mode === "sit" ? round.cat.sock : null;
      for (const sock of round.floor)
        if (sock.id !== under) least = Math.min(least, round.openOf(sock).length);
    }
    expect(least).toBeGreaterThanOrEqual(1);
  });
});

describe("sock-pairs 난이도", () => {
  it("틀리지 않는 기계 → 늘 깨고 20초 밑으로는 못 깬다", () => {
    const results = runs(looker(MACHINE));
    expect(results.every((result) => result.isCleared && result.misses === 0)).toBe(true);
    expect(Math.min(...results.map((result) => result.seconds))).toBeGreaterThan(20);
  });

  it("잘하는 손 → 가운데 40~60초, 거의 안 틀린다", () => {
    const results = runs(looker(HANDS.good)),
      seconds = median(results.map((result) => result.seconds));
    expect(seconds).toBeGreaterThanOrEqual(40);
    expect(seconds).toBeLessThanOrEqual(60);
    expect(median(results.map((result) => result.misses))).toBeLessThanOrEqual(1);
  });

  it("보통 손 → 가운데 55~85초, 몇 번 틀린다", () => {
    const results = runs(looker(HANDS.fair)),
      seconds = median(results.map((result) => result.seconds));
    expect(seconds).toBeGreaterThanOrEqual(55);
    expect(seconds).toBeLessThanOrEqual(85);
    expect(median(results.map((result) => result.misses))).toBeGreaterThanOrEqual(2);
  });

  it("서툰 손 → 그래도 늘 130초 안에 깬다", () => {
    const results = runs(looker(HANDS.poor));
    expect(results.every((result) => result.isCleared)).toBe(true);
    expect(Math.max(...results.map((result) => result.seconds))).toBeLessThan(130);
  });

  it.each([
    ["바닥 아무 데나 초당 3번", masher(3)],
    ["바닥 아무 데나 초당 6번", masher(6)],
    ["양말만 골라 초당 5번", sockMasher(5)],
    ["양말만 골라 초당 2번", sockMasher(2)],
  ])("마구 누르기(%s) → 200초를 눌러도 못 깨고 10초에 남는 것이 거의 없다", (_name, hand) => {
    const results = runs(hand),
      kept = results.reduce((sum, result) => sum + result.countAt10, 0) / results.length;
    expect(results.some((result) => result.isCleared)).toBe(false);
    expect(Math.max(...results.map((result) => result.peak))).toBeLessThan(GOAL / 2);
    expect(kept).toBeLessThan(0.5);
  });
});

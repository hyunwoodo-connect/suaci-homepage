import { describe, expect, it } from "vitest";

import type { Item, Round, RoundEvent } from "./round";
import { beginRound, keepGoing, startRound, stepRound } from "./round";
import type { Kind } from "./rules";
import { CATCH_Y, KINDS } from "./rules";
import { FRAME, human, perfect, play, shaker, still } from "./testing/bots";

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);

/** 길을 비우고 원하는 것 하나만 떨어뜨린 판 */
function roundWith(kind: Kind, x: number, count = 0): Round {
  const round = startRound(120, 1);
  beginRound(round);
  round.items.length = 0;
  round.course.drops.length = 0;
  round.course.at = 1e6;
  round.count = count;
  const item: Item = {
    id: 99,
    kind,
    x,
    y: CATCH_Y + 0.2,
    landX: x,
    landAt: round.time + 0.05,
    speed: 4,
    isSpill: false,
    vx: 0,
    vy: 0,
    isPast: false,
  };
  round.items.push(item);
  return round;
}

/** seconds 동안 가만히 서서 일어난 일을 모은다 */
function run(round: Round, seconds: number, wanted = 0): RoundEvent[] {
  const seen: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += FRAME) seen.push(...stepRound(round, wanted, FRAME));
  return seen;
}

describe("round", () => {
  it("시작 전에는 시계가 돌지 않고 아무것도 떨어지지 않는다", () => {
    const round = startRound(120, 5);
    run(round, 3);
    expect(round.time).toBe(0);
    expect(round.count).toBe(0);
    expect(round.items).toHaveLength(1);
  });

  it("첫 손길 → 떠 있던 동전이 바로 들어온다(1초 안에 첫 보상)", () => {
    const round = startRound(120, 5);
    beginRound(round);
    const seen = run(round, 1);
    expect(seen.some((event) => event.type === "catch")).toBe(true);
    expect(round.count).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ["coin", 1],
    ["note", 3],
    ["gold", 5],
  ] as const)("%s 를 받으면 %i 개가 모인다", (kind, value) => {
    const round = roundWith(kind, 0);
    run(round, 0.5);
    expect(round.count).toBe(value);
  });

  it("손이 닿지 않는 동전은 바닥에 떨어진다(모이지 않는다)", () => {
    const round = roundWith("coin", 1.2);
    const seen = run(round, 1);
    expect(round.count).toBe(0);
    expect(seen.some((event) => event.type === "floor")).toBe(true);
  });

  it("고지서를 맞으면 동전 다섯 개가 튀어 나가고, 그 동전은 다시 떨어진다", () => {
    const round = roundWith("bill", 0, 30);
    const seen = run(round, 0.3);
    const hit = seen.find((event) => event.type === "hit");
    expect(hit).toMatchObject({ kind: "bill", lost: 5 });
    expect(round.count).toBe(25);
    expect(round.hits).toBe(1);
    expect(round.items.filter((item) => item.isSpill)).toHaveLength(5);
  });

  it("튀어 나간 동전은 쫓아가면 도로 받는다", () => {
    const round = roundWith("bill", 0, 30);
    for (let t = 0; t < 4; t += FRAME) stepRound(round, perfect(round), FRAME);
    expect(round.count).toBeGreaterThan(25);
  });

  it("빈 저금통으로 맞으면 잃는 것이 없다(0 아래로 내려가지 않는다)", () => {
    const round = roundWith("bill", 0, 0);
    const seen = run(round, 0.3);
    expect(seen.find((event) => event.type === "hit")).toMatchObject({ lost: 0 });
    expect(round.count).toBe(0);
    expect(round.items.filter((item) => item.isSpill)).toHaveLength(0);
  });

  it("고지서가 옆을 스치면 맞지 않고 '스쳤다'만 알린다", () => {
    const reach = KINDS.bill.reach;
    const round = roundWith("bill", reach + 0.15, 10);
    const seen = run(round, 0.5);
    expect(round.count).toBe(10);
    expect(seen.filter((event) => event.type === "graze")).toHaveLength(1);
    expect(seen.some((event) => event.type === "hit")).toBe(false);
  });

  it("맞은 직후에는 잠깐 다시 맞지 않는다", () => {
    const round = roundWith("bill", 0, 30);
    run(round, 0.1);
    const again = roundWith("bill", 0);
    round.items.push(...again.items);
    round.items[round.items.length - 1].landAt = round.time + 0.05;
    run(round, 0.3);
    expect(round.hits).toBe(1);
  });

  it("목표에 닿으면 깼다고 정확히 한 번만 알리고, 같은 걸음에 고지서를 맞지 않는다", () => {
    const round = roundWith("coin", 0, 119);
    const bill = roundWith("bill", 0).items[0];
    round.items.unshift(bill);
    const seen = run(round, 2);
    expect(seen.filter((event) => event.type === "clear")).toHaveLength(1);
    expect(seen.some((event) => event.type === "hit")).toBe(false);
    expect(round.mode).toBe("done");
    expect(round.count).toBe(120);
  });

  it("금화로 목표를 넘겨도 목표의 수에서 멈춘다", () => {
    const round = roundWith("gold", 0, 118);
    run(round, 0.5);
    expect(round.count).toBe(120);
  });

  it("자석을 받으면 얼마 동안 조금 떨어진 동전도 끌려온다", () => {
    const round = roundWith("magnet", 0);
    run(round, 0.3);
    expect(round.magnet).toBeGreaterThan(0);
    const coin = roundWith("coin", 0.62).items[0];
    coin.landAt = round.time + 0.6;
    coin.y = CATCH_Y + 2.4;
    round.items.push(coin);
    run(round, 1);
    expect(round.count).toBe(1);
  });

  it("계속 놀기 → 목표 없이 0 부터 다시 모으고, 다시는 깨지 않는다", () => {
    const { round } = play(11, perfect, 200);
    expect(round.mode).toBe("done");
    keepGoing(round);
    const seen: RoundEvent[] = [];
    for (let t = 0; t < 60; t += FRAME) seen.push(...stepRound(round, perfect(round), FRAME));
    expect(seen.some((event) => event.type === "clear")).toBe(false);
    expect(round.count).toBeGreaterThan(120);
  });

  it("새 판은 앞 판의 것을 하나도 물려받지 않는다", () => {
    const { round: played } = play(11, human(11, 0.2), 200);
    expect(played.time).toBeGreaterThan(0);
    const fresh = startRound(120, 11);
    expect(fresh).toMatchObject({ mode: "wait", time: 0, count: 0, combo: 0, hits: 0, best: 0 });
    expect(fresh.magnet + fresh.daze + fresh.shield).toBe(0);
    expect(fresh.items).toHaveLength(1);
  });
});

describe("한 판의 길이", () => {
  it("빈틈없이 받아도 30초 안에는 못 깬다(가장 빠른 길도 40초 안팎)", () => {
    const times = SEEDS.map((seed) => play(seed, perfect, 200).clearedAt ?? Infinity);
    expect(Math.min(...times)).toBeGreaterThan(38);
    expect(Math.max(...times)).toBeLessThan(55);
    const at30 = SEEDS.map((seed) => play(seed, perfect, 30).round.count);
    expect(Math.max(...at30)).toBeLessThan(100);
  });

  it("길을 따라가는 손은 고지서를 맞지 않는다 — 피할 수 없는 배치가 없다", () => {
    const hits = SEEDS.map((seed) => play(seed, perfect, 90, null).round.hits);
    const total = hits.reduce((sum, count) => sum + count, 0);
    // 자석이 동전을 끌어오다 고지서 밑으로 데려가는 드문 일만 남는다
    expect(total).toBeLessThanOrEqual(2);
  });

  it("가만히 서 있으면 2분이 지나도 못 깬다", () => {
    const cleared = SEEDS.filter((seed) => play(seed, still, 120).clearedAt !== null);
    expect(cleared).toHaveLength(0);
  });

  it("마구 흔들면 30초에 목표의 반도 못 모으고, 깨더라도 70초를 넘긴다", () => {
    const at30 = SEEDS.map((seed) => play(seed, shaker, 30).round.count);
    expect(Math.max(...at30)).toBeLessThan(60);
    const times = SEEDS.map((seed) => play(seed, shaker, 120).clearedAt ?? Infinity);
    expect(Math.min(...times)).toBeGreaterThan(70);
  });

  it("서툰 손은 45초~110초, 익숙한 손은 40초~60초에 깬다", () => {
    const clumsy = SEEDS.map((seed) => play(seed, human(seed, 0.2), 240).clearedAt ?? Infinity);
    const sorted = [...clumsy].sort((a, b) => a - b);
    expect(sorted[0]).toBeGreaterThan(45);
    expect(sorted[sorted.length - 1]).toBeLessThan(110);
    const skilled = SEEDS.map((seed) => play(seed, human(seed, 0.8), 240).clearedAt ?? Infinity);
    expect(Math.min(...skilled)).toBeGreaterThan(40);
    expect(Math.max(...skilled)).toBeLessThan(60);
  });
});

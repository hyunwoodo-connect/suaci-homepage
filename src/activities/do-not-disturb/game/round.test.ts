import { describe, expect, it } from "vitest";

import type { Item, Round, RoundEvent } from "./round";
import { OOPS_LOSS, beginStroke, rateAt, slashRound, startRound, stepRound } from "./round";
import { seeded } from "./seeded";

const DT = 1 / 60;
const GOAL = 70;

function begin(seed = 1, goal: number | null = GOAL): Round {
  return startRound(goal, seeded(seed));
}

function poke(round: Round, item: Item): RoundEvent[] {
  return slashRound(round, item.x - 0.01, item.y, item.x + 0.01, item.y);
}

function flyUntil(round: Round, isDone: (round: Round) => boolean, limit = 60) {
  while (!isDone(round) && round.time < limit) stepRound(round, DT);
}

/** 판을 끝까지 논다: 한 프레임마다 play 가 긋는다. 걸린 시간(초)을 돌려준다 */
function playUntilClear(round: Round, play: (round: Round) => void, limit = 600): number {
  while (!round.isCleared && round.time < limit) {
    stepRound(round, DT);
    play(round);
  }
  return round.time;
}

/** 다 아는 손: 꺼야 할 것이 닿을 수 있게 되자마자 하나도 안 놓치고, 덤이 가장 많게 다섯씩 끊어 긋는다 */
function allKnowing(round: Round) {
  for (const item of [...round.items]) {
    if (item.isNice || round.isCleared) continue;
    const isRisky = round.items.some(
      (other) => other.isNice && Math.hypot(other.x - item.x, other.y - item.y) < 0.2,
    );
    if (isRisky) continue;
    if (round.strokeHits >= 5) beginStroke(round);
    poke(round, item);
  }
}

/**
 * 사람 모형: 떠 있는 것 하나가 꼭대기에 이르면 그때 보이는 것들을 한 획에 긋는다.
 * 일 알림은 skill 만큼만 맞히고, 반가운 것은 clumsy 만큼 같이 그어 버린다
 */
function human(seed: number, skill: number, clumsy: number) {
  const rand = seeded(seed + 99),
    seen = new Set<number>();
  return (round: Round) => {
    const fresh = round.items.filter((item) => !seen.has(item.id) && item.age > 0.35);
    if (!fresh.some((item) => item.vy < 0.6)) return;
    beginStroke(round);
    for (const item of fresh.sort((a, b) => a.x - b.x)) {
      seen.add(item.id);
      if (round.isCleared || round.isBladeBroken) continue;
      const isHit = item.isNice ? rand() < clumsy : rand() < skill;
      if (isHit) poke(round, item);
    }
  };
}

/** 마구 긋는 손: 쉬지 않고 판 전체를 가로세로로 긋는다 */
function flail(round: Round) {
  beginStroke(round);
  for (let y = 0.2; y < 3; y += 0.2) slashRound(round, -2, y, 2, y);
}

describe("round", () => {
  it("처음에는 알림 하나가 폰 위에 떠 있다", () => {
    const round = begin();
    expect(round.items).toHaveLength(1);
    expect(round.items[0].isNice).toBe(false);
  });

  it("일 알림을 그으면 꺼지고 수가 는다", () => {
    const round = begin();
    const events = poke(round, round.items[0]);
    expect(events[0].type).toBe("cut");
    expect(round.count).toBe(1);
    expect(round.items).toHaveLength(0);
  });

  it("닿지 않게 그으면 아무 일도 없다", () => {
    const round = begin();
    const events = slashRound(round, -0.6, 0.5, 0.6, 0.5);
    expect(events).toHaveLength(0);
    expect(round.count).toBe(0);
  });

  it("빠르게 그어 프레임 사이로 지나가도 선분에 닿으면 꺼진다", () => {
    const round = begin();
    const events = slashRound(round, -3, 1.95, 3, 1.95);
    expect(events.map((e) => e.type)).toEqual(["cut"]);
  });

  it("놓친 알림은 벌 없이 사라진다", () => {
    const round = begin();
    const events: RoundEvent[] = [];
    while (round.time < 3) events.push(...stepRound(round, DT));
    expect(events.some((e) => e.type === "miss")).toBe(true);
    expect(round.count).toBe(0);
  });

  it("첫 8초에는 반가운 알림이 나오지 않는다", () => {
    const round = begin(3);
    const kinds: boolean[] = [];
    while (round.time < 7.9)
      for (const e of stepRound(round, DT)) if (e.type === "spawn") kinds.push(e.item.isNice);
    expect(kinds.length).toBeGreaterThan(4);
    expect(kinds.every((isNice) => !isNice)).toBe(true);
  });

  it("한 획에 셋을 끄면 덤 하나, 다섯이면 하나 더", () => {
    const round = begin();
    round.items = [0, 1, 2, 3, 4].map((i) => ({
      ...round.items[0],
      id: 10 + i,
      x: -0.5 + i * 0.25,
    }));
    beginStroke(round);
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    const bonuses = events.map((e) => (e.type === "cut" ? e.bonus : -1));
    expect(bonuses).toEqual([0, 0, 1, 0, 1]);
    expect(round.count).toBe(7);
    expect(round.bestCombo).toBe(5);
  });

  it("뜸을 들이면 이어 긋기가 끊긴다", () => {
    const round = begin();
    const first = round.items[0];
    round.items = [first, { ...first, id: 11, x: 0.5 }, { ...first, id: 12, x: -0.5 }];
    beginStroke(round);
    poke(round, round.items[0]);
    poke(round, round.items[0]);
    stepRound(round, 0.6);
    const events = poke(round, round.items[0]);
    expect(events[0]).toMatchObject({ type: "cut", hits: 1, bonus: 0 });
  });

  it("반가운 것을 그으면 셋이 되돌아가고 그 획은 끊긴다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = 10;
    round.items = [
      { ...first, id: 11, x: -0.4, kind: "chicken", isNice: true },
      { ...first, id: 12, x: 0.4 },
    ];
    beginStroke(round);
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    expect(events.map((e) => e.type)).toEqual(["oops"]);
    expect(round.count).toBe(10 - OOPS_LOSS);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(0);
    beginStroke(round);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(1);
  });

  it("끈 것이 없을 때 반가운 것을 그어도 0 아래로 내려가지 않는다", () => {
    const round = begin();
    round.items = [{ ...round.items[0], kind: "heart", isNice: true }];
    const events = poke(round, round.items[0]);
    expect(events[0]).toMatchObject({ type: "oops", lost: 0 });
    expect(round.count).toBe(0);
  });

  it("반가운 것은 그림보다 좁게 닿는다 — 스치기만 해서는 안 꺼진다", () => {
    const round = begin();
    round.items = [{ ...round.items[0], kind: "parcel", isNice: true }];
    const events = slashRound(round, -1, 1.95 + 0.18, 1, 1.95 + 0.18);
    expect(events).toHaveLength(0);
  });

  it("막 튀어나온 반가운 것은 폰 앞의 손가락에 걸리지 않는다", () => {
    const round = begin(5);
    flyUntil(round, (r) => r.items.some((item) => item.isNice));
    const fresh = round.items.find((item) => item.isNice);
    expect(fresh).toBeDefined();
    const types = fresh ? poke(round, fresh).map((e) => e.type) : [];
    expect(types).not.toContain("oops");
  });

  it("목표를 채우면 한 번만 깨고, 같은 획의 나머지는 건드리지 않는다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = GOAL - 1;
    round.items = [
      { ...first, id: 11, x: -0.4 },
      { ...first, id: 12, x: 0, kind: "chicken", isNice: true },
      { ...first, id: 13, x: 0.4 },
    ];
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    expect(events.map((e) => e.type)).toEqual(["cut", "clear"]);
    expect(round.count).toBe(GOAL);
    expect(round.items).toHaveLength(2);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(0);
    expect(stepRound(round, DT)).toHaveLength(0);
  });

  it("덤으로 목표를 넘어도 수는 목표에서 멈춘다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = GOAL - 1;
    round.strokeHits = 2;
    round.strokeAt = round.time;
    round.items = [first];
    poke(round, first);
    expect(round.count).toBe(GOAL);
  });

  it("끝없이 놀 때는 깨지 않는다", () => {
    const round = begin(2, null);
    playUntilClear(round, allKnowing, 90);
    expect(round.isCleared).toBe(false);
    expect(round.count).toBeGreaterThan(GOAL);
  });

  it("갈수록 빨리 나온다", () => {
    expect(rateAt(40)).toBeGreaterThan(rateAt(0) * 1.6);
    expect(rateAt(500)).toBe(rateAt(100));
  });

  it("30초 안에는 어떤 요령으로도 못 깬다 — 나온 수와 덤의 상한이 목표에 못 미친다", () => {
    let spawned = 1;
    for (let t = 0; t < 30; t += DT) spawned += rateAt(t) * DT;
    // 덤은 다섯에 둘이 가장 많다
    const most = Math.ceil(spawned) * 1.4;
    expect(most).toBeLessThan(GOAL);
  });

  it("다 아는 손도 30초를 넘겨야 깬다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const seconds = playUntilClear(begin(seed), allKnowing);
      expect(seconds).toBeGreaterThan(33);
      expect(seconds).toBeLessThan(56);
    }
  });

  it("보통 사람은 한 판에 55~100초, 잘하는 사람은 40~60초", () => {
    const usual: number[] = [],
      good: number[] = [];
    for (let seed = 1; seed <= 20; seed += 1) {
      usual.push(playUntilClear(begin(seed), human(seed, 0.72, 0.22)));
      good.push(playUntilClear(begin(seed), human(seed, 0.95, 0.03)));
    }
    const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
    expect(Math.min(...usual)).toBeGreaterThan(45);
    expect(mean(usual)).toBeGreaterThan(55);
    expect(Math.max(...usual)).toBeLessThan(100);
    expect(mean(good)).toBeGreaterThan(40);
    expect(mean(good)).toBeLessThan(60);
    expect(mean(good)).toBeLessThan(mean(usual) * 0.88);
  });

  it("마구 긋기만 하면 보통 사람보다 오래 걸린다", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const wild = playUntilClear(begin(seed), flail),
        usual = playUntilClear(begin(seed), human(seed, 0.72, 0.22));
      expect(wild).toBeGreaterThan(usual);
      expect(wild).toBeGreaterThan(45);
    }
  });

  it("한 묶음의 떨어질 자리는 서로 겹치지 않는다 — 반가운 것만 피해 그을 길이 늘 있다", () => {
    const round = begin(7);
    let closest = Infinity,
      crowds = 0;
    while (round.time < 60) {
      stepRound(round, DT);
      const lands = round.queue.map((queued) => queued.land).sort((a, b) => a - b);
      if (lands.length >= 3) crowds += 1;
      for (let i = 1; i < lands.length; i += 1)
        closest = Math.min(closest, lands[i] - lands[i - 1]);
    }
    expect(crowds).toBeGreaterThan(10);
    // 가장 큰 묶음(일곱)에서도 칸의 절반은 떨어져 있다
    expect(closest).toBeGreaterThan(0.14);
  });
});

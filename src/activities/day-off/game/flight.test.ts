import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { DAY_OFF_GOAL } from "../goal";
import type { Flight, FlightEvent } from "./flight";
import { MID } from "./course";
import { SHIELD_SECONDS, flyOn, pickReach, startFlight, stepFlight } from "./flight";
import { BASE_SPEED, BODY, CALM_PICK, CEIL, EASY_PICK, FLOOR, PICK, TOP_SPEED } from "./rules";
import { DT, FAIR, GOOD, LOST, POOR, flyGreedy, flyHuman, flyPerfect, shouldHold, spread } from "./testing/pilots"; // prettier-ignore

const GOAL = DAY_OFF_GOAL.count;

/** hold 가 정하는 대로 seconds 초를 난다. 일어난 일을 모아 돌려준다 */
function fly(flight: Flight, seconds: number, hold: (flight: Flight) => boolean): FlightEvent[] {
  const events: FlightEvent[] = [];
  for (let t = 0; t < seconds && !flight.isCleared; t += DT) {
    flight.isHolding = hold(flight);
    events.push(...stepFlight(flight, DT));
  }
  return events;
}

/** 길을 보지 않고 0.5초 박자로 누르고 떼는 첫 손이 height 에서 떠나 10초 동안 모은 수 */
function gatherBlind(height: number): number {
  const flight = startFlight(GOAL);
  flight.y = height;
  fly(flight, 10, ({ time }) => time % 1 < 0.5);
  return flight.count;
}

/** 다음 회사의 것으로 곧장 날아가 부딪힌다 */
function crash(flight: Flight): FlightEvent[] {
  const before = flight.hits,
    events: FlightEvent[] = [];
  for (let t = 0; t < 60 && flight.hits === before; t += DT) {
    const target = flight.course.pests.find((pest) => pest.x > flight.x + 0.5);
    flight.isHolding = target ? target.y > flight.y + flight.slope * 1.2 : shouldHold(flight);
    events.push(...stepFlight(flight, DT));
  }
  return events;
}

/** 보통과 서툰 사이의 손(디렉터가 잰 보통 손에 가깝다)으로 깰 때까지 난다. 일어난 일을 돌려준다 */
function flyWatched(flight: Flight, seed: number): FlightEvent[] {
  const rand = seeded(seed),
    events: FlightEvent[] = [];
  let decideIn = 0,
    error = 0;
  while (flight.time < 200 && !flight.isCleared) {
    decideIn -= DT;
    if (decideIn <= 0) {
      decideIn = 0.25 * (0.7 + rand() * 0.6);
      error = error * 0.6 + (rand() + rand() + rand() - 1.5) * 1.3;
      flight.isHolding = shouldHold(flight, error);
    }
    events.push(...stepFlight(flight, DT));
  }
  return events;
}

function times(skill: typeof GOOD, runs: number) {
  const flights = Array.from({ length: runs }, (_, i) => flyHuman(skill, i * 7919 + 3, GOAL));
  for (const flight of flights) expect(flight.isCleared).toBe(true);
  return spread(flights.map((flight) => flight.time));
}

describe("날기", () => {
  it("시연의 어느 높이에서 눌러도 → 박자로만 누르는 첫 손이 10초에 여남은 개는 모은다", () => {
    const heights = [3.7, 4.1, 4.5, 4.9, 5.3, 5.9];
    const counts = heights.map((height) => {
      const runs = Array.from({ length: 20 }, () => gatherBlind(height));
      return Math.min(...runs);
    });
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(10);
  });

  it("누르면 오르고 떼면 내려간다 — 곧바로 꺾이지 않고 물결을 그린다", () => {
    const up = startFlight(GOAL);
    fly(up, 0.1, () => true);
    expect(up.slope).toBeGreaterThan(0);
    expect(up.slope).toBeLessThan(0.6);
    fly(up, 0.6, () => true);
    const top = up.y;
    expect(top).toBeGreaterThan(MID + 0.2);
    fly(up, 0.12, () => false);
    // 뗀 직후에도 잠깐은 더 오른다
    expect(up.y).toBeGreaterThan(top);
    fly(up, 1, () => false);
    expect(up.y).toBeLessThan(top);
  });

  it("바닥과 천장에 닿아도 멈추지 않고 스치며 나아간다", () => {
    for (const isHolding of [true, false]) {
      const flight = startFlight(GOAL),
        events = fly(flight, 6, () => isHolding);
      expect(events.some((event) => event.type === "scrape")).toBe(true);
      expect(flight.y).toBeGreaterThanOrEqual(FLOOR + BODY - 1e-6);
      expect(flight.y).toBeLessThanOrEqual(CEIL - BODY + 1e-6);
      expect(flight.x).toBeGreaterThan(20);
      expect(flight.hits).toBe(0);
    }
  });

  it("첫 손길은 반드시 도장을 낚는다 — 누르든 떼든 코앞의 것은 잡힌다", () => {
    for (const isHolding of [true, false]) {
      const flight = startFlight(GOAL);
      fly(flight, 1.2, () => isHolding);
      expect(flight.count).toBeGreaterThanOrEqual(1);
    }
  });

  it("헤매는 손일수록 도장이 잘 잡힌다(첫머리와 바람이 없을 때)", () => {
    expect(pickReach(0, 0)).toBeCloseTo(EASY_PICK);
    expect(pickReach(500, 0)).toBeCloseTo(CALM_PICK);
    expect(pickReach(500, 1)).toBeCloseTo(PICK);
  });

  it("이어 모으면 바람이 차고 빨라진다. 놓치면 줄이 끊기고 바람이 빠진다", () => {
    const flight = startFlight(GOAL);
    fly(flight, 12, shouldHold);
    expect(flight.wind).toBeGreaterThan(0.95);
    expect(flight.speed).toBeGreaterThan(TOP_SPEED - 0.4);
    expect(flight.chain).toBeGreaterThan(20);
    const events = fly(flight, 3, () => true);
    expect(events.some((event) => event.type === "miss")).toBe(true);
    expect(flight.chain).toBe(0);
    expect(flight.wind).toBeLessThan(0.6);
    expect(flight.speed).toBeLessThan(TOP_SPEED - 0.5);
    expect(flight.speed).toBeGreaterThanOrEqual(BASE_SPEED * 0.8);
  });

  it("바람을 탄 순간을 알린다 — 잦아들었다 다시 탈 때만 또 알린다", () => {
    const flight = startFlight(GOAL),
      first = fly(flight, 14, shouldHold),
      count = (events: FlightEvent[]) => events.filter((event) => event.type === "gust").length;
    expect(count(first)).toBe(1);
    // 길을 벗어나 바람이 다 빠진 뒤 다시 이어 모으면 또 한 번
    const lost = fly(flight, 4, () => true);
    expect(flight.wind).toBeLessThan(0.25);
    expect(count(lost)).toBe(0);
    expect(count(fly(flight, 8, shouldHold))).toBe(1);
  });

  it("놓치면 몇 개를 잇다 끊겼는지 알린다", () => {
    const flight = startFlight(GOAL);
    fly(flight, 8, shouldHold);
    const chain = flight.chain,
      miss = fly(flight, 3, () => true).find((event) => event.type === "miss");
    expect(chain).toBeGreaterThan(10);
    expect(miss).toMatchObject({ type: "miss" });
    expect(miss && "broke" in miss ? miss.broke : 0).toBeGreaterThanOrEqual(chain);
  });

  it("보통 손도 한 판에 한 번은 바람을 탄다", () => {
    const gusts = Array.from({ length: 12 }, (_, i) => {
      const flight = startFlight(GOAL, i + 1),
        events = flyWatched(flight, i * 7919 + 3);
      return events.filter((event) => event.type === "gust").length;
    }).sort((a, b) => a - b);
    expect(gusts[6]).toBeGreaterThanOrEqual(1);
  });
});

describe("부딪히기", () => {
  it("덜컹하며 도장을 흘리고 느려진다 — 판은 끝나지 않는다", () => {
    const flight = startFlight(GOAL);
    fly(flight, 4, shouldHold);
    const events = crash(flight),
      hit = events.find((event) => event.type === "hit");
    expect(hit).toBeDefined();
    expect(flight.hits).toBe(1);
    expect(flight.dropped).toBe(6);
    expect(flight.daze).toBeGreaterThan(0);
    expect(flight.chain).toBe(0);
    expect(flight.isCleared).toBe(false);
    // 다시 길을 따라가면 다시 모인다
    const before = flight.count;
    fly(flight, 5, shouldHold);
    expect(flight.count).toBeGreaterThan(before + 8);
  });

  it("가진 것보다 많이 흘리지 않는다", () => {
    const flight = startFlight(GOAL);
    fly(flight, 4, shouldHold);
    flight.count = 1;
    crash(flight);
    expect(flight.count).toBeGreaterThanOrEqual(0);
    expect(flight.dropped).toBeLessThanOrEqual(1 + flight.count + 6);
  });

  it("거듭 부딪히면 자동응답이 켜져 한동안 튕겨 낸다", () => {
    const flight = startFlight(GOAL);
    fly(flight, 4, shouldHold);
    const events = [...crash(flight), ...crash(flight)];
    expect(events.some((event) => event.type === "shield")).toBe(true);
    expect(flight.shield).toBeGreaterThan(SHIELD_SECONDS - 0.5);
    const hits = flight.hits,
      first = flight.shield;
    fly(flight, 1, shouldHold);
    expect(flight.shield).toBeLessThan(first);
    // 켜져 있는 동안은 일부러 들이받아도 잃지 않는다(들이받을 때까지 켜 둔다)
    const during: FlightEvent[] = [];
    for (let t = 0; t < 60 && !during.some((event) => event.type === "deflect"); t += DT) {
      flight.shield = SHIELD_SECONDS;
      const target = flight.course.pests.find((pest) => pest.x > flight.x + 0.5);
      flight.isHolding = target ? target.y > flight.y + flight.slope * 1.2 : true;
      during.push(...stepFlight(flight, DT));
    }
    expect(during.some((event) => event.type === "deflect")).toBe(true);
    expect(flight.hits).toBe(hits);
    flight.shield = 1;
    const after = fly(flight, 1.5, shouldHold);
    expect(after.some((event) => event.type === "shieldEnd")).toBe(true);
  });
});

describe("깨기", () => {
  it("빈틈없는 손은 한 번도 부딪히지 않고 놓치지 않는다", () => {
    const flight = flyPerfect(GOAL, 120);
    expect(flight.isCleared).toBe(true);
    expect(flight.hits).toBe(0);
    expect(flight.bestChain).toBeGreaterThan(110);
    expect(flight.time).toBeGreaterThan(33);
    expect(flight.time).toBeLessThan(41);
  });

  it("길을 따라가는 손은 300번을 조금씩 달리 날아도 한 번도 부딪히지 않는다", () => {
    const rand = seeded(11);
    for (let run = 0; run < 300; run += 1) {
      const flight = startFlight(GOAL, run + 1),
        // 판마다 다른 길을, 다른 박자로 조금 늦거나 이르게 누른다
        lag = (rand() - 0.5) * 0.24,
        wobble = rand() * 6.28;
      fly(flight, 11, (it) => shouldHold(it, lag + Math.sin(it.x * 0.7 + wobble) * 0.12));
      expect(flight.hits).toBe(0);
    }
  });

  it("목표에 닿는 걸음에 한 번만 알리고, 그 뒤로는 아무 일도 없다", () => {
    const flight = startFlight(GOAL),
      events = fly(flight, 120, shouldHold),
      clears = events.filter((event) => event.type === "clear");
    expect(clears).toHaveLength(1);
    expect(events[events.length - 1].type).toBe("clear");
    expect(flight.count).toBeGreaterThanOrEqual(GOAL);
    const { time, x } = flight;
    expect(stepFlight(flight, DT)).toEqual([]);
    expect(flight.time).toBe(time);
    expect(flight.x).toBe(x);
  });

  it("가장 욕심 많은 손도 31초 안에는 못 깬다", () => {
    const flight = flyGreedy(GOAL, 120);
    expect(flight.isCleared).toBe(true);
    expect(flight.time).toBeGreaterThanOrEqual(31);
  });

  it("손을 대지 않거나 누르고만 있어서는 깰 수 없다", () => {
    for (const isHolding of [true, false]) {
      const flight = startFlight(GOAL);
      fly(flight, 240, () => isHolding);
      expect(flight.isCleared).toBe(false);
      expect(flight.count).toBeLessThan(GOAL / 2);
    }
  });

  it("마구 두드리는 손은 길을 따라가는 보통 사람보다 훨씬 늦다", () => {
    const rand = seeded(5);
    const ways: ((flight: Flight) => boolean)[] = [
      (flight) => Math.floor(flight.time * 18) % 2 === 0,
      (flight) => Math.floor(flight.time * 12) % 2 === 0,
      (flight) => Math.floor(flight.time * 6) % 2 === 0,
      () => rand() < 0.5,
    ];
    for (const way of ways) {
      const flight = startFlight(GOAL);
      fly(flight, 85, way);
      expect(flight.isCleared).toBe(false);
    }
  });

  it("계속 놀기: 낮은 데서 다시 떠올라 곧 새 도장을 만나고, 다시 깨지지 않는다", () => {
    const flight = flyPerfect(GOAL, 120);
    flyOn(flight);
    expect(flight.goal).toBeNull();
    expect(flight.y).toBeLessThan(2);
    const soon = fly(flight, 5, shouldHold);
    expect(soon.some((event) => event.type === "stamp")).toBe(true);
    const events = [...soon, ...fly(flight, 15, shouldHold)];
    expect(flight.count).toBeGreaterThan(GOAL + 40);
    expect(flight.hits).toBe(0);
    expect(events.some((event) => event.type === "clear")).toBe(false);
    // 지나간 길은 버려서 쌓이지 않는다
    expect(flight.course.stamps.length).toBeLessThan(80);
  });
});

describe("걸리는 시간(사람 모형)", () => {
  it("잘하는 사람은 60초 안쪽, 보통 사람은 45~100초 — 잘하면 눈에 띄게 빠르다", () => {
    const good = times(GOOD, 30),
      fair = times(FAIR, 30);
    expect(good.min).toBeGreaterThanOrEqual(31);
    expect(good.median).toBeLessThan(60);
    expect(fair.median).toBeGreaterThanOrEqual(45);
    expect(fair.median).toBeLessThan(100);
    expect(good.median).toBeLessThanOrEqual(fair.median * 0.75);
  });

  it("서툰 사람은 2분 20초, 많이 서툰 사람도 3분 반 안에 깬다", () => {
    expect(times(POOR, 24).p90).toBeLessThan(140);
    expect(times(LOST, 24).p90).toBeLessThan(210);
  });
});

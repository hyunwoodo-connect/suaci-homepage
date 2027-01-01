import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { SKIPS } from "../goal";
import { chartOf, lengthOf, WHOLE } from "./chart";
import type { Happening } from "./rules";
import { LEAD, Round } from "./rules";
import type { Skill } from "./testing";
import { playBlind, playWith } from "./testing";

// 박자 게임의 규칙: 줄이 바닥을 칠 때의 톡만 점수다. 손 모형으로 난이도 표를 지킨다

const DT = 1 / 240;
const SEEDS = Array.from({ length: 40 }, (_, i) => i);
const EXACT: Skill = { jitter: 0, lag: 0, stray: 0, lapse: 0, eager: 0 },
  GOOD: Skill = { jitter: 0.045, lag: 0.3, stray: 0.004, lapse: 0.004, eager: 0 },
  MIDDLE: Skill = { jitter: 0.07, lag: 0.6, stray: 0.015, lapse: 0.01, eager: 0.1 },
  POOR: Skill = { jitter: 0.1, lag: 0.9, stray: 0.03, lapse: 0.03, eager: 0.12 };

/** 시작한 판 */
function begun(seed = 1): Round {
  const rng = seeded(seed),
    round = new Round(rng);
  round.start();
  return round;
}

/** 조건이 될 때까지 시간을 보내고 그동안 일어난 일을 모은다 */
function run(round: Round, until: (round: Round) => boolean, limit = 30): Happening[] {
  const out: Happening[] = [];
  for (let t = 0; t < limit && !until(round); t += DT) out.push(...round.advance(DT));
  return out;
}

/** 딱 맞는 때에서 off 초 벗어난 때까지 보낸다 */
function wait(round: Round, off: number): Happening[] {
  const first = run(round, (one) => one.until !== null);
  const rest = run(round, (one) => one.until === null || one.until <= -off);
  return [...first, ...rest];
}

/** 줄 하나를 딱 맞게 넘는다 */
function skip(round: Round): Happening[] {
  const before = wait(round, 0),
    tapped = round.tap(),
    count = round.count,
    after = run(round, (one) => one.count > count || one.down > 0, 2);
  return [...before, ...tapped, ...after];
}

/** 줄 하나를 안 뛰어 걸리고 일어날 때까지 기다린다 */
function trip(round: Round): Happening[] {
  const fall = run(round, (one) => one.down > 0),
    rise = run(round, (one) => one.down <= 0);
  return [...fall, ...rise];
}

function typesOf(events: Happening[]): string[] {
  return events.map((one) => one.type);
}

function middle(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

describe("박자표", () => {
  it("어느 판이나 → 쉰 바퀴이고 안 걸리면 같은 시간이 걸린다", () => {
    for (const seed of SEEDS) {
      const rng = seeded(seed),
        chart = chartOf(rng);
      expect(chart).toHaveLength(SKIPS);
      expect(lengthOf(chart)).toBeCloseTo(WHOLE, 1);
    }
  });

  it("판마다 → 가운데 구간의 차례와 빠르기가 다르다", () => {
    const kinds = SEEDS.map((seed) => {
      const rng = seeded(seed),
        chart = chartOf(rng);
      return chart.map((beat) => beat.period.toFixed(2)).join(" ");
    });
    expect(new Set(kinds).size).toBeGreaterThan(SEEDS.length / 2);
  });

  it("마지막 구간 → 가장 빠르고, 세고 나서 시작한다", () => {
    for (const seed of SEEDS) {
      const rng = seeded(seed),
        chart = chartOf(rng),
        last = chart.filter((beat) => beat.isFinal),
        rest = chart.filter((beat) => !beat.isFinal),
        slowestLast = Math.max(...last.map((beat) => beat.period)),
        fastestRest = Math.min(...rest.map((beat) => beat.period));
      expect(last.length).toBeGreaterThanOrEqual(6);
      expect(last[0].isCounted).toBe(true);
      expect(slowestLast).toBeLessThan(fastestRest);
    }
  });

  it("세지 않고 이어 도는 줄 → 빠르기가 한 바퀴에 0.06초 넘게 바뀌지 않는다(속임 없음)", () => {
    for (const seed of SEEDS) {
      const rng = seeded(seed),
        chart = chartOf(rng);
      for (let i = 1; i < chart.length; i += 1) {
        if (chart[i].isCounted) continue;
        const change = Math.abs(chart[i].period - chart[i - 1].period);
        expect(change).toBeLessThanOrEqual(0.0601);
      }
    }
  });

  it("빠르기가 눈에 띄게 바뀌는 곳 → 그 앞에서 곰이 알렸거나 세고 시작한다", () => {
    for (const seed of SEEDS) {
      const rng = seeded(seed),
        chart = chartOf(rng);
      for (let i = 1; i < chart.length; i += 1) {
        const change = Math.abs(chart[i].period - chart[i - 1].period);
        if (change < 0.025 || chart[i].isCounted) continue;
        const from = Math.max(0, i - 12),
          told = chart.slice(from, i).some((beat) => beat.call !== null);
        expect(told).toBe(true);
      }
    }
  });
});

describe("판", () => {
  it("시작하기 전 → 줄이 혼자 돌 뿐 눌러도 점수가 없다", () => {
    const rng = seeded(1),
      round = new Round(rng);
    run(round, () => false, 6);
    expect(round.isDemo).toBe(true);
    expect(round.count).toBe(0);
    expect(round.misses).toBe(0);
  });

  it("첫 손짓 → 점수 없이 곰이 '하나 둘'을 세고, 그 박자대로 줄이 바닥을 친다", () => {
    const round = begun(),
      events = run(round, (one) => one.passes[0].isStruck),
      counts = events.filter((one) => one.type === "count");
    expect(round.count).toBe(0);
    expect(counts).toEqual([
      { type: "count", n: 1 },
      { type: "count", n: 2 },
    ]);
    expect(typesOf(events).at(-1)).toBe("beat");
  });

  it("줄이 바닥을 칠 때 톡 → PERFECT 로 넘고 콤보가 오른다", () => {
    const round = begun(),
      first = skip(round),
      second = skip(round);
    expect(first).toContainEqual({ type: "over", isPerfect: true, combo: 1 });
    expect(second).toContainEqual({ type: "over", isPerfect: true, combo: 2 });
    expect(round.count).toBe(2);
  });

  it("조금 어긋난 톡 → 넘지만 PERFECT 는 아니다", () => {
    const round = begun();
    wait(round, 0.09);
    const events = [...round.tap(), ...run(round, (one) => one.count > 0 || one.down > 0, 2)];
    expect(events).toContainEqual({ type: "over", isPerfect: false, combo: 1 });
  });

  it("너무 이른 톡 → 줄에 걸리고 EARLY 라고 알린다", () => {
    const round = begun();
    wait(round, -0.35);
    round.tap();
    const events = run(round, (one) => one.down > 0, 2);
    expect(events).toContainEqual({ type: "why", slip: "early" });
    expect(round.count).toBe(0);
    expect(round.misses).toBe(1);
  });

  it("늦은 톡 → 걸린 바로 뒤에 눌렀으면 LATE 라고 알린다", () => {
    const round = begun();
    run(round, (one) => one.down > 0);
    run(round, () => false, 0.05);
    expect(round.tap()).toEqual([{ type: "why", slip: "late" }]);
  });

  it("안 뛰었다 → MISS 라고 알린다", () => {
    const round = begun(),
      events = trip(round);
    expect(events).toContainEqual({ type: "why", slip: "miss" });
  });

  it("한 줄에 두 번 눌러도 → 한 번만 넘는다", () => {
    const round = begun();
    wait(round, 0);
    round.tap();
    round.tap();
    run(round, () => false, 0.05);
    round.tap();
    run(round, (one) => one.count > 0 || one.down > 0, 2);
    expect(round.count).toBe(1);
  });

  it("걸려도 → 센 수는 그대로이고 콤보만 끊긴다. 곰이 다시 세고 돌린다", () => {
    const round = begun();
    skip(round);
    skip(round);
    skip(round);
    const events = trip(round);
    expect(round.count).toBe(3);
    expect(round.combo).toBe(0);
    expect(round.bestCombo).toBe(3);
    expect(typesOf(events)).toContain("up");
    expect(round.isHolding).toBe(true);
    const again = skip(round);
    expect(again).toContainEqual({ type: "count", n: 2 });
    expect(round.count).toBe(4);
  });

  it("곰이 세는 동안 톡 → 제자리에서 헛뛸 뿐, 세던 것은 이어진다. 걸린 수는 늘지 않는다", () => {
    const round = begun();
    run(round, (one) => one.counted.n === 1);
    const events = round.tap(),
      after = run(round, (one) => !one.isHolding);
    expect(typesOf(events)).toEqual(["jump"]);
    expect(after.filter((one) => one.type === "count")).toHaveLength(1);
    expect(round.misses).toBe(0);
    expect(round.count).toBe(0);
  });

  it("거푸 걸린 손 → 0.16초 늦어도 넘겨 준다. 네 번 이어 넘으면 다시 제대로 본다", () => {
    const strict = begun();
    wait(strict, 0.16);
    expect(strict.down).toBeGreaterThan(0);

    const round = begun();
    trip(round);
    trip(round);
    expect(round.isCoached).toBe(true);
    wait(round, 0.16);
    round.tap();
    run(round, (one) => one.count > 0 || one.down > 0, 2);
    expect(round.count).toBe(1);
    for (let i = 0; i < 4; i += 1) skip(round);
    wait(round, 0.16);
    expect(round.down).toBeGreaterThan(0);
  });

  it("쉰 번 넘으면 → 깬다", () => {
    const round = begun();
    let events: Happening[] = [];
    for (let i = 0; i < SKIPS; i += 1) events = skip(round);
    expect(round.isClear).toBe(true);
    expect(typesOf(events).at(-1)).toBe("clear");
    expect(round.misses).toBe(0);
    expect(round.bestCombo).toBe(SKIPS);
  });

  it("구간이 바뀔 때 → 빠르기를 알리고, 동료는 두 번 끼러 온다", () => {
    const round = begun(),
      events: Happening[] = [];
    for (let i = 0; i < SKIPS; i += 1) events.push(...skip(round));
    const stages = events.filter((one) => one.type === "stage"),
      calls = stages.map((one) => one.call).filter((call) => call !== null),
      guests = stages.map((one) => one.guest?.who).filter((who) => who !== undefined);
    expect(calls).toContain("speed");
    expect(calls).toContain("slow");
    expect(calls.at(-1)).toBe("finale");
    expect([...guests].sort()).toEqual(["boss", "cat"]);
  });

  it("딱 맞는 때 → 줄이 발밑을 지나기 바로 앞, 바닥을 치는 소리와 같은 때다", () => {
    const round = begun(),
      events = wait(round, 0),
      [next] = round.passes;
    expect(typesOf(events).at(-1)).toBe("beat");
    expect(next.at - round.time).toBeCloseTo(LEAD, 2);
  });
});

describe("손 모형", () => {
  it("틀리지 않는 손 → 어느 판이나 30초를 넘기고 같은 시간에 깬다", () => {
    for (const seed of SEEDS) {
      const { seconds, misses } = playWith(seed, EXACT);
      expect(misses).toBe(0);
      expect(seconds).toBeGreaterThan(30);
      expect(seconds).toBeCloseTo(WHOLE, 0);
    }
  });

  it("잘하는 손 → 가운데가 40~60초", () => {
    const plays = SEEDS.map((seed) => playWith(seed, GOOD)),
      seconds = middle(plays.map((one) => one.seconds));
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(60);
  });

  it("보통 손 → 가운데가 55~85초이고 여러 번 걸린다", () => {
    const plays = SEEDS.map((seed) => playWith(seed, MIDDLE)),
      seconds = middle(plays.map((one) => one.seconds)),
      misses = middle(plays.map((one) => one.misses));
    expect(seconds).toBeGreaterThan(55);
    expect(seconds).toBeLessThan(85);
    expect(misses).toBeGreaterThanOrEqual(3);
  });

  it("서툰 손 → 모두 130초 안에 깬다", () => {
    const seconds = SEEDS.map((seed) => playWith(seed, POOR).seconds);
    expect(Math.max(...seconds)).toBeLessThan(130);
  });

  it("가만히 있는 손 → 1분이 지나도 0", () => {
    const round = begun();
    run(round, () => false, 60);
    expect(round.count).toBe(0);
  });

  it.each([0.08, 0.15, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.84, 1, 1.2, 1.5])(
    "%s초마다 마구 누르는 손 → 10초에 셋을 못 넘고, 1분에도 못 깬다",
    (every) => {
      for (const seed of SEEDS.slice(0, 12)) {
        expect(playBlind(seed, every, 10)).toBeLessThanOrEqual(3);
        expect(playBlind(seed, every, 60)).toBeLessThan(SKIPS * 0.7);
      }
    },
  );
});

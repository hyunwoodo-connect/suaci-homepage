import { describe, expect, it } from "vitest";

import { HELP_MS, NEXT_MS } from "./round";
import { STAGES } from "./sky";
import {
  CLUMSY,
  RUSHING,
  RUSHING_FROM_START,
  SKILLED,
  SKILLED_PERSON,
  playHand,
  playIdle,
  playScribble,
  spread,
} from "./testing/players";

// 한 판의 길이와 꼼수. 사람 모형(testing/players)은 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
/** 손마다 씨앗 60개로 논 기록(초) — 여러 테스트가 같이 쓴다 */
const skilled = seeds.map((seed) => playHand(SKILLED, seed)),
  person = seeds.map((seed) => playHand(SKILLED_PERSON, seed)),
  clumsy = seeds.map((seed) => playHand(CLUMSY, seed)),
  rushing = seeds.map((seed) => playHand(RUSHING, seed)),
  rushingFromStart = seeds.map((seed) => playHand(RUSHING_FROM_START, seed));
const seconds = (runs: readonly { seconds: number }[]) => spread(runs.map((run) => run.seconds));

describe("한 판의 길이", () => {
  it("손댈 수 없이 기다리는 시간은 한 판에 4초 안이다(별자리가 바뀌는 틈뿐)", () => {
    const waiting = ((STAGES.length - 1) * NEXT_MS) / 1000;
    expect(waiting).toBeLessThan(4);
  });

  it("길을 읽는 손은 한 번도 안 틀리고 1분 안에 깬다", () => {
    for (const run of skilled) expect(run).toMatchObject({ isCleared: true, slips: 0 });
    expect(seconds(skilled).max).toBeLessThan(60);
  });

  it("읽는 사람(추정)은 1분 안팎이다(45초~75초)", () => {
    const { min, max } = seconds(person);
    expect(min).toBeGreaterThan(45);
    expect(max).toBeLessThan(75);
  });

  it("두 걸음 앞만 보는 서툰 손도 어느 판이든 2분 안에 깬다", () => {
    for (const run of clumsy) expect(run.isCleared).toBe(true);
    expect(seconds(clumsy).max).toBeLessThan(120);
  });

  it("실력이 기록에 실린다: 서툰 손의 가장 빠른 판도 읽는 손의 가장 느린 판보다 느리다", () => {
    expect(seconds(clumsy).min).toBeGreaterThan(seconds(skilled).max * 1.3);
    expect(seconds(clumsy).min).toBeGreaterThan(seconds(person).max);
  });

  it("같은 손이면 판이 달라도 기록이 비슷하다(읽는 손의 기록은 판 운에 안 흔들린다)", () => {
    const { min, max } = seconds(skilled);
    expect(max - min).toBeLessThan(1);
  });
});

describe("생각 없이 긋는 손은 읽는 손을 못 이긴다", () => {
  it("아무 선이나 긋는 빠른 손: 가장 운 좋은 판도 읽는 손의 가장 느린 판보다 1.3배 넘게 느리다", () => {
    for (const run of rushing) expect(run.isCleared).toBe(true);
    expect(seconds(rushing).min).toBeGreaterThan(seconds(skilled).max * 1.3);
  });

  it("아무 선이나 긋는 빠른 손: 보통 판(중앙값)은 읽는 손의 2배 가까이 걸리고, 읽는 사람(추정)보다도 느리다", () => {
    expect(seconds(rushing).median).toBeGreaterThan(seconds(skilled).max * 1.8);
    expect(seconds(rushing).median).toBeGreaterThan(seconds(person).max);
  });

  it("아무 선이나 긋는 빠른 손은 한 판에 열 번 넘게 틀린다(틀림이 값이다)", () => {
    const slips = spread(rushing.map((run) => run.slips));
    expect(slips.min).toBeGreaterThanOrEqual(8);
    expect(slips.median).toBeGreaterThanOrEqual(12);
  });

  it("시작 별만 알고 길은 안 읽는 빠른 손: 보통 판은 읽는 손의 1.5배, 읽는 손을 이기는 판은 스무 판에 하나도 안 된다", () => {
    const limit = seconds(skilled).min,
      wins = rushingFromStart.filter((run) => run.seconds < limit).length;
    expect(seconds(rushingFromStart).median).toBeGreaterThan(limit * 1.5);
    expect(wins).toBeLessThan(seeds.length / 20);
  });
});

describe("꼼수", () => {
  it("기다렸다가 짚어 주는 대로만 긋는 손: 기다리는 시간만으로도 읽는 사람(추정)의 한 판보다 길다", () => {
    const helped = STAGES.filter((spec) => !spec.isForgiving).length,
      waiting = (helped * HELP_MS) / 1000;
    expect(waiting).toBeGreaterThan(seconds(person).max);
    expect(waiting).toBeGreaterThan(seconds(skilled).max * 2);
  });

  it("보지 않고 마구 긋는 손은 10분을 그어도 못 깬다", () => {
    for (const seed of seeds.slice(0, 20)) {
      const run = playScribble(seed, 600);
      expect(run.isCleared).toBe(false);
    }
  });

  it("별 하나를 누른 채 가만히 두면 아무것도 그려지지 않는다", () => {
    expect(playIdle(1, 60).isCleared).toBe(false);
  });
});

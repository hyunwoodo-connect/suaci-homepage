import { describe, expect, it } from "vitest";

import { KNOTS } from "./knots";
import { DEAL_GRAB, SNAP_SECONDS, WIND_INTRO, WIND_RATE, WIND_TURNS } from "./rules";
import {
  CASUAL,
  CLUMSY,
  SKILLED,
  playFollower,
  playHuman,
  playMash,
  playPerfect,
  spread,
} from "./testing/player";

// 한 판의 길이를 지킨다. 사람 모형(testing/player)은 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다

const RUNS = 40;
/** 이론상 가장 빠른 판(초)의 바닥 — 연출과 구슬의 빠르기만으로 이만큼은 걸린다 */
const FASTEST = 10;
const seeds = Array.from({ length: RUNS }, (_, i) => i + 1);

describe("한 판의 길이", () => {
  it("가장 적게, 가장 빨리 옮기는 봇도 10초 안에는 못 깬다(서버의 최소 시간은 이 값에 맞춘다)", () => {
    const runs = seeds.map((seed) => playPerfect(seed));
    for (const run of runs) {
      expect(run.isCleared).toBe(true);
      expect(run.seconds).toBeGreaterThan(FASTEST);
    }
  });

  it("손댈 수 없이 구경만 하는 시간은 한 판에 10초 안팎이다", () => {
    const fixed = KNOTS.length * (SNAP_SECONDS + DEAL_GRAB) + WIND_INTRO + WIND_TURNS / WIND_RATE;
    expect(fixed).toBeLessThan(10);
  });

  it("익숙한 사람은 25~40초, 처음 하는 사람은 45~75초에 깬다", () => {
    const skilled = spread(seeds.map((seed) => playHuman(SKILLED, seed).seconds)),
      casual = spread(seeds.map((seed) => playHuman(CASUAL, seed).seconds));
    expect(skilled.median).toBeGreaterThan(25);
    expect(skilled.median).toBeLessThan(40);
    expect(casual.median).toBeGreaterThan(45);
    expect(casual.median).toBeLessThan(75);
    // 실력이 기록에 보인다
    expect(skilled.median).toBeLessThanOrEqual(casual.median * 0.75);
  });

  it("서툰 사람도 모두 깨고, 열에 아홉은 2분 안에 깬다", () => {
    const runs = seeds.map((seed) => playHuman(CLUMSY, seed));
    for (const run of runs) expect(run.isCleared).toBe(true);
    expect(spread(runs.map((run) => run.seconds)).p90).toBeLessThanOrEqual(120);
  });

  it("고리만 따라가는 손도 끝내 깨지만, 스스로 푸는 보통 손보다 뚜렷이 느리다", () => {
    const followers = seeds.map((seed) => playFollower(seed)),
      casual = spread(seeds.map((seed) => playHuman(CASUAL, seed).seconds));
    for (const run of followers) expect(run.isCleared).toBe(true);
    const slowest = spread(followers.map((run) => run.seconds));
    expect(slowest.median).toBeGreaterThan(casual.median * 1.5);
    expect(slowest.p90).toBeLessThan(150);
  });

  it("아무 구슬이나 마구 끌어서는 2분이 지나도 못 깬다", () => {
    for (let seed = 1; seed <= 3; seed += 1) {
      const run = playMash(seed, 120);
      expect(run.isCleared).toBe(false);
    }
    // 2분짜리 판을 세 번 흘려 5초 가까이 걸린다 — 다른 테스트와 같이 돌 때 기본 한도를 넘지 않게
  }, 20_000);
});

import { describe, expect, it } from "vitest";

import { NEXT_MS } from "./round";
import { STAGES } from "./sky";
import { CLUMSY, SKILLED, playHand, playIdle, playScribble, spread } from "./testing/players";

// 한 판의 길이와 꼼수. 사람 모형(testing/players)은 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

describe("한 판의 길이", () => {
  it("손댈 수 없이 기다리는 시간은 한 판에 4초 안이다(별자리가 바뀌는 틈뿐)", () => {
    const waiting = ((STAGES.length - 1) * NEXT_MS) / 1000;
    expect(waiting).toBeLessThan(4);
  });

  it("길을 읽는 손은 한 번도 안 틀리고 1분 안에 깬다", () => {
    const runs = seeds.map((seed) => playHand(SKILLED, seed));
    for (const run of runs) expect(run).toMatchObject({ isCleared: true, slips: 0 });
    expect(spread(runs.map((run) => run.seconds)).max).toBeLessThan(60);
  });

  it("해 보면서 긋는 서툰 손도 2분 안팎에 깬다(중앙값 2분 안, 가장 느린 판도 2분 30초 안)", () => {
    const runs = seeds.map((seed) => playHand(CLUMSY, seed));
    for (const run of runs) expect(run.isCleared).toBe(true);
    const seconds = spread(runs.map((run) => run.seconds));
    expect(seconds.median).toBeLessThan(120);
    expect(seconds.max).toBeLessThan(150);
  });

  it("실력이 기록에 실린다: 서툰 손의 가장 빠른 판도 읽는 손의 가장 느린 판보다 느리다", () => {
    const skilled = spread(seeds.map((seed) => playHand(SKILLED, seed).seconds)),
      clumsy = spread(seeds.map((seed) => playHand(CLUMSY, seed).seconds));
    expect(clumsy.min).toBeGreaterThan(skilled.max * 1.3);
  });

  it("같은 손이면 판이 달라도 기록이 비슷하다(읽는 손의 기록은 판 운에 안 흔들린다)", () => {
    const skilled = spread(seeds.map((seed) => playHand(SKILLED, seed).seconds));
    expect(skilled.max - skilled.min).toBeLessThan(1);
  });
});

describe("꼼수", () => {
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

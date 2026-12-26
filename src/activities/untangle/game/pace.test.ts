import { describe, expect, it } from "vitest";

import {
  CASUAL,
  CLUMSY,
  SKILLED,
  playHuman,
  playMash,
  playPerfect,
  spread,
} from "./testing/player";

// 한 판의 길이를 지킨다. 사람 모형(testing/player)은 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다

const RUNS = 40;
const seeds = Array.from({ length: RUNS }, (_, i) => i + 1);

describe("한 판의 길이", () => {
  it("가장 적게, 가장 빨리 옮기는 봇도 31초 안에는 못 깬다", () => {
    const runs = seeds.map((seed) => playPerfect(seed));
    for (const run of runs) {
      expect(run.isCleared).toBe(true);
      expect(run.seconds).toBeGreaterThan(31);
    }
  });

  it("익숙한 사람은 40~60초, 처음 하는 사람은 60~100초에 깬다", () => {
    const skilled = spread(seeds.map((seed) => playHuman(SKILLED, seed).seconds)),
      casual = spread(seeds.map((seed) => playHuman(CASUAL, seed).seconds));
    expect(skilled.median).toBeGreaterThan(40);
    expect(skilled.median).toBeLessThan(60);
    expect(casual.median).toBeGreaterThan(60);
    expect(casual.median).toBeLessThan(100);
    // 실력이 기록에 보인다
    expect(skilled.median).toBeLessThanOrEqual(casual.median * 0.75);
  });

  it("서툰 사람도 모두 깨고, 열에 아홉은 110초 안에 깬다", () => {
    const runs = seeds.map((seed) => playHuman(CLUMSY, seed));
    for (const run of runs) expect(run.isCleared).toBe(true);
    expect(spread(runs.map((run) => run.seconds)).p90).toBeLessThanOrEqual(110);
  });

  it("아무 구슬이나 마구 끌어서는 2분이 지나도 못 깬다", () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const run = playMash(seed, 120);
      expect(run.isCleared).toBe(false);
    }
  });
});

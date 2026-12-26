import { describe, expect, it } from "vitest";

import { AVERAGE, CLUMSY, SKILLED, play, playMash, playPerfect, spread } from "./player";

// 기록이 손에 달렸는가: 손의 모형(능숙·보통·서툰)과 꼼수(마구 누르기)로 판을 돌려 걸린 시간의 분포를 본다

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

function secondsOf(runs: readonly { seconds: number }[]): number[] {
  return runs.map((run) => run.seconds);
}

describe("balance", () => {
  const perfect = SEEDS.map((seed) => playPerfect(seed)),
    skilled = spread(secondsOf(SEEDS.map((seed) => play(SKILLED, seed)))),
    average = spread(secondsOf(SEEDS.map((seed) => play(AVERAGE, seed)))),
    clumsy = spread(secondsOf(SEEDS.map((seed) => play(CLUMSY, seed))));

  it("완벽한 손 300판: 한 번도 박히지 않고, 31초보다 빨리 깨지 못한다", () => {
    for (const run of perfect) {
      expect(run.round.stucks).toBe(0);
      expect(run.round.stolen).toBe(0);
      expect(run.round.phase).toBe("done");
    }
    expect(spread(secondsOf(perfect)).min).toBeGreaterThan(31);
  });

  it("완벽한 손은 판마다 거의 같은 시간에 깬다(판의 운이 손의 차이보다 작다)", () => {
    const times = secondsOf(perfect),
      gap = Math.max(...times) - Math.min(...times);
    expect(gap).toBeLessThan(1);
    expect(gap).toBeLessThan(average.median - skilled.median);
  });

  it("능숙한 손은 33~42초, 보통 손의 0.75배보다 빠르다", () => {
    expect(skilled.median).toBeGreaterThan(33);
    expect(skilled.median).toBeLessThan(42);
    expect(skilled.median).toBeLessThan(average.median * 0.75);
  });

  it("처음 하는 보통 손은 45초 안에 깨지 못하고 60~100초쯤 걸린다", () => {
    expect(average.min).toBeGreaterThan(45);
    expect(average.median).toBeGreaterThan(55);
    expect(average.median).toBeLessThan(100);
  });

  it("서툰 손도 열에 아홉은 110초 안에 깬다", () => {
    expect(clumsy.p90).toBeLessThan(105);
  });

  it("마구 누르기(번갈아·한쪽만·느리게)는 보통 손보다 늦고 30초 안에 절대 못 깬다", () => {
    const some = SEEDS.slice(0, 120);
    for (const [rate, only] of [
      [12, null],
      [5, null],
      [12, -1],
      [8, 1],
      [20, null],
    ] as const) {
      const mash = spread(secondsOf(some.map((seed) => playMash(seed, rate, only))));
      expect(mash.min).toBeGreaterThan(45);
      expect(mash.median).toBeGreaterThan(average.median);
    }
  });

  it("능숙한 손이 빈 그루터기 앞에서 기다리는 시간은 통나무가 오는 시간뿐이다", () => {
    // 완벽한 손이 쪼갠 통나무마다 기다린 시간 = 다음 통나무가 뛰어오르는 동안(0.56~0.8초) — 그동안 화면에서는 통나무가 오고 있다
    const [run] = perfect;
    expect(run.idle / run.round.splits).toBeLessThan(0.8);
  });

  it("프레임이 느려도(초당 30번) 완벽한 손의 기록은 달라지지 않는다", () => {
    const smooth = playPerfect(5).seconds,
      choppy = playPerfect(5, 1 / 30).seconds;
    expect(Math.abs(smooth - choppy)).toBeLessThan(1.2);
  });
});

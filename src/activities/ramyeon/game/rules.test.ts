import { describe, expect, it } from "vitest";

import type { Round } from "./rules";
import { bandOf, begin, BOWLS, newRound, stepRound } from "./rules";

const STEP = 1 / 60;

/** hand 로 seconds 초를 끓인다 */
function play(hand: (round: Round, time: number) => boolean, seconds: number): Round {
  const round = newRound();
  begin(round);
  for (let time = 0; time < seconds && round.phase !== "done"; time += STEP)
    stepRound(round, STEP, hand(round, time));
  return round;
}

/** 띠의 가운데를 겨누는 손. lag: 본 것이 손에 닿기까지(초), off: 겨눔이 빗나가는 폭 */
function tendingHand(lag: number, off: number) {
  const seen: number[] = [];
  let seed = 5;
  return (round: Round): boolean => {
    seen.push(round.heat);
    const back = Math.round(lag / STEP),
      at = Math.max(0, seen.length - 1 - back),
      heat = seen[at],
      band = bandOf(round),
      top = Math.min(band.high, 1),
      mid = (band.low + top) / 2;
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647 - 0.5) * 2 * off;
    return heat < mid + noise;
  };
}

describe("라면 물 올렸어", () => {
  it("가만히 둔다 → 물도 못 끓인다", () => {
    const round = play(() => false, 300);
    expect(round.bowl).toBe(0);
    expect(round.stage).toBe(0);
  });

  it("계속 누르고 있는다 → 넘치기만 하고 한 그릇도 못 끓인다", () => {
    const round = play(() => true, 300);
    expect(round.bowl).toBe(0);
    expect(round.spills).toBeGreaterThan(10);
  });

  it("같은 박자로 마구 누른다 → 어떤 박자로도 못 깬다", () => {
    for (const duty of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])
      for (const beat of [0.15, 0.3, 0.6]) {
        const round = play((_, time) => (time % beat) / beat < duty, 300);
        expect(round.phase, `duty ${duty} beat ${beat}`).not.toBe("done");
      }
  });

  it("불을 잘 보는 손 → 세 그릇을 1분 남짓에 끓인다, 한 번도 안 망친다", () => {
    const round = play(tendingHand(0.1, 0.02), 200);
    expect(round.phase).toBe("done");
    expect(round.bowl).toBe(BOWLS);
    expect(round.spills + round.colds).toBe(0);
    expect(round.time).toBeLessThan(75);
  });

  it("서툰 손 → 망쳐 가면서도 2분 안에 끓인다, 잘 보는 손보다 느리다", () => {
    const good = play(tendingHand(0.1, 0.02), 300),
      poor = play(tendingHand(0.4, 0.22), 300);
    expect(poor.phase).toBe("done");
    expect(poor.time).toBeLessThan(120);
    expect(good.time).toBeLessThan(poor.time - 4);
  });

  it("물을 끓이는 동안은 약해도 벌이 없다", () => {
    const round = play(() => false, 30);
    expect(round.colds).toBe(0);
  });
});

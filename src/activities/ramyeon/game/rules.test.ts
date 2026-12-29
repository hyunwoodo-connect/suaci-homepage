import { describe, expect, it } from "vitest";

import type { Round } from "./rules";
import { addedOf, bandOf, begin, BOWLS, needOf, newRound, stageOf, stepRound, WARN } from "./rules";

const STEP = 1 / 60;

/** 씨앗이 같으면 늘 같은 주사위 */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const SEEDS = [123457, 987651, 55555333, 31337, 777777, 4242421, 90210, 1618033];

/** hand 로 seconds 초를 끓인다 */
function play(hand: (round: Round, time: number) => boolean, seconds: number, seed = 3): Round {
  const random = dice(seed),
    round = newRound(random);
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

  it("첫 그릇의 처음 10초는 계속 눌러도 안 넘친다 — 거품이 테두리 아래에서 멈춘다", () => {
    const early = play(() => true, 9.9);
    expect(early.spills).toBe(0);
    expect(early.foam).toBeLessThan(0.7);
    expect(early.foam).toBeGreaterThan(0.3);
    const late = play(() => true, 13);
    expect(late.spills).toBeGreaterThan(0);
  });

  it("같은 단계에서 두 번 망치면 띠가 바로 가장 넓어진다", () => {
    const round = newRound(dice(3));
    begin(round);
    round.stage = 1;
    round.slips = 1;
    const once = bandOf(round);
    round.slips = 2;
    const twice = bandOf(round);
    round.slips = 9;
    const most = bandOf(round);
    expect(twice.high - twice.low).toBeGreaterThan(once.high - once.low);
    expect(twice).toEqual(most);
  });

  it("둘째·셋째 그릇은 물이 더 빨리 끓는다", () => {
    const round = newRound(dice(3));
    const first = needOf(round);
    round.bowl = 1;
    const second = needOf(round);
    round.bowl = 2;
    const third = needOf(round);
    expect(second).toBeLessThan(first);
    expect(third).toBeLessThan(second);
    round.stage = 1;
    expect(needOf(round)).toBe(stageOf(round).need);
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

  it("재료의 차례가 어떻게 섞여도 잘 보는 손은 안 망치고 1분 안에 끓인다", () => {
    for (const seed of SEEDS) {
      const round = play(tendingHand(0.1, 0.02), 200, seed);
      expect(round.phase, `seed ${seed}`).toBe("done");
      expect(round.spills + round.colds, `seed ${seed}`).toBe(0);
      expect(round.time, `seed ${seed}`).toBeLessThan(60);
    }
  });

  it("반응이 0.5초 늦은 손 → 차례가 어떻게 섞여도 2분 남짓에는 끓인다", () => {
    for (const seed of SEEDS) {
      const round = play(tendingHand(0.5, 0.1), 300, seed);
      expect(round.phase, `seed ${seed}`).toBe("done");
      expect(round.time, `seed ${seed}`).toBeLessThan(135);
    }
  });

  it("첫 그릇은 늘 면 → 스프 → 달걀이고, 다음 그릇부터 판마다 섞인다", () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const round = newRound(dice(seed));
      expect(round.orders[0]).toEqual([1, 2, 3]);
      seen.add(round.orders[1].join());
      round.stage = 2;
      expect(addedOf(round)).toEqual(["noodle", "soup"]);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it("서툰 손 → 망쳐 가면서도 2분 안에 끓인다, 잘 보는 손보다 느리다", () => {
    const good = play(tendingHand(0.1, 0.02), 300),
      poor = play(tendingHand(0.4, 0.22), 300);
    expect(poor.phase).toBe("done");
    expect(poor.time).toBeLessThan(120);
    expect(good.time).toBeLessThan(poor.time - 4);
  });

  it("첫 그릇에는 고비가 없고, 둘째·셋째 그릇에 하나씩 온다(만두 → 전화)", () => {
    const round = newRound(),
      hand = tendingHand(0.1, 0.02),
      seen: string[] = [];
    begin(round);
    for (let time = 0; time < 200 && round.phase !== "done"; time += STEP)
      for (const event of stepRound(round, STEP, hand(round)))
        if (event.type === "twist") seen.push(`${round.bowl}:${event.kind}`);
    expect(seen).toEqual(["1:dumpling", "2:phone"]);
  });

  it("고비는 알린 뒤 1초가 지나야 열을 바꾼다", () => {
    const round = newRound(),
      hand = tendingHand(0.1, 0.02);
    begin(round);
    let warnedAt = -1,
      hitAt = -1;
    for (let time = 0; time < 200 && hitAt < 0; time += STEP)
      for (const event of stepRound(round, STEP, hand(round))) {
        if (event.type === "warn") warnedAt = round.time;
        if (event.type === "twist") hitAt = round.time;
      }
    expect(warnedAt).toBeGreaterThan(0);
    expect(hitAt - warnedAt).toBeGreaterThanOrEqual(WARN - STEP);
  });

  it("물을 끓이는 동안은 약해도 벌이 없다", () => {
    const round = play(() => false, 30);
    expect(round.colds).toBe(0);
  });
});

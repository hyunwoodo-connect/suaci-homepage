import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import type { Beat, Tug, TugStep } from "./tug";
import { EASE_LINE, easedBeat, isSlack, makeBeat, startTug, stepTug, tensionAt } from "./tug";

const STEP = 16;
const BEAT: Beat = { holds: [800, 800], slackMs: 500 };

/** ms 동안 그 손(hand)으로 당긴다. 일어난 일들을 돌려준다 */
function run(beat: Beat, tug: Tug, ms: number, hand: (tug: Tug) => number): TugStep[] {
  const seen: TugStep[] = [];
  for (let t = 0; t < ms; t += STEP) {
    const step = stepTug(beat, tug, hand(tug), STEP);
    if (step !== "none") seen.push(step);
    if (step === "out") break;
  }
  return seen;
}

/** 박자를 읽는 손: 팽팽하면 늦추고 느슨하면 끝까지 당긴다 */
const reader = (beat: Beat) => (tug: Tug) => (isSlack(beat, tug) ? 1.1 : 0.3);

/** 성급한 손: waitMs 동안 늦추고 있다가, 붙들고 있는데도 확 당긴다 */
function hastyHand(waitMs: number): (tug: Tug) => number {
  return (tug) => (tug.sinceMs < waitMs ? 0.2 : 1.3);
}

describe("tug", () => {
  it("버팀이 없는 양말 → 끝까지 끌면 바로 뽑힌다", () => {
    const tug = startTug();
    expect(stepTug({ holds: [], slackMs: 500 }, tug, 0.6, STEP)).toBe("none");
    expect(stepTug({ holds: [], slackMs: 500 }, tug, 1, STEP)).toBe("out");
  });

  it("박자를 읽는 손 → 버티는 수만큼 당겨 뽑는다(놓치지 않는다)", () => {
    const seen = run(BEAT, startTug(), 5000, reader(BEAT));
    expect(seen).toEqual(["yank", "out"]);
  });

  it("단단히 붙든 뒤에 확 당김 → 놓친다, 뽑지 못한다", () => {
    const seen = run(BEAT, startTug(), 700, hastyHand(600));
    expect(seen).toEqual(["slip"]);
  });

  it("잡자마자 끝까지 당겨 그대로 둠 → 헛당김 한 번뿐이다. 놓치지도 뽑지도 않는다", () => {
    const seen = run(BEAT, startTug(), 5000, () => 1.2);
    expect(seen).toEqual(["late"]);
  });

  it("놓침 → 한 번 당긴 만큼을 잃는다", () => {
    const tug = startTug();
    run(BEAT, tug, 1200, reader(BEAT));
    expect(tug.stage).toBe(1);
    run(BEAT, tug, 700, hastyHand(600));
    expect(tug.stage).toBe(0);
  });

  it("늦춘 채 가만히 있음 · 누르고만 있음 → 놓치지도 뽑지도 않는다", () => {
    for (const pull of [0, EASE_LINE]) expect(run(BEAT, startTug(), 8000, () => pull)).toEqual([]);
  });

  it("힘 → 붙드는 순간 반은 팽팽하고 곧 다 차오르며, 느슨할 때만 0 이다", () => {
    const at = (sinceMs: number) => tensionAt(BEAT, { ...startTug(), sinceMs });
    expect(at(0)).toBe(0.5);
    expect(at(200)).toBeLessThan(1);
    expect(at(500)).toBe(1);
    expect(at(700)).toBe(1);
    expect(at(900)).toBe(0);
  });

  it("박자 → 처음 둘은 버팀이 없고, 뒤로 갈수록 많이 버티고 틈이 짧다. 판마다 다르다", () => {
    const first = makeBeat(1, seeded(1)),
      third = makeBeat(2, seeded(1)),
      last = makeBeat(11, seeded(1)),
      other = makeBeat(11, seeded(2));
    expect(first.holds).toEqual([]);
    expect(third.holds).toHaveLength(1);
    expect(last.holds).toHaveLength(3);
    expect(makeBeat(9, seeded(1)).holds).toHaveLength(3);
    expect(last.slackMs).toBeLessThan(third.slackMs);
    expect(other.holds).not.toEqual(last.holds);
  });

  it("버티는 시간 → 0.6~2.6초에 흩어진다. 그 편차가 길어진 틈(1.5배)보다 훨씬 크다", () => {
    const holds: number[] = [];
    for (let seed = 0; seed < 200; seed += 1) holds.push(...makeBeat(11, seeded(seed)).holds);
    const shortest = Math.min(...holds),
      longest = Math.max(...holds),
      widest = easedBeat(makeBeat(2, seeded(0)), 9).slackMs;
    expect(shortest).toBeGreaterThanOrEqual(600);
    expect(longest).toBeLessThanOrEqual(2600);
    expect(longest - shortest).toBeGreaterThan(widest * 1.7);
  });

  it("마구 당겼다 놓았다 하는 손 → 가장 질긴 양말을 60초에 뽑지 못한다(100판에 열 판 아래)", () => {
    let wins = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      const rng = seeded(seed),
        beat = makeBeat(11, rng),
        period = 200 + rng() * 500,
        tug = startTug();
      let clock = 0;
      const seen = run(beat, tug, 60000, () => {
        clock += STEP;
        return clock % period < period / 2 ? 1.2 : 0;
      });
      if (seen.includes("out")) wins += 1;
    }
    expect(wins).toBeLessThan(10);
  });

  it("네 번 놓친 양말 → 느슨한 틈이 1.5배가 된다(세 번까지는 그대로, 더는 안 늘어난다)", () => {
    expect(easedBeat(BEAT, 3)).toBe(BEAT);
    expect(easedBeat(BEAT, 4)).toEqual({ holds: BEAT.holds, slackMs: 750 });
    expect(easedBeat(BEAT, 9)).toEqual({ holds: BEAT.holds, slackMs: 750 });
  });

  it("세 번 아깝게 늦음 → 느슨한 틈이 1.5배가 된다(두 번까지는 그대로, 놓친 것과 겹쳐도 1.5배)", () => {
    expect(easedBeat(BEAT, 0, 2)).toBe(BEAT);
    expect(easedBeat(BEAT, 0, 3)).toEqual({ holds: BEAT.holds, slackMs: 750 });
    expect(easedBeat(BEAT, 9, 9)).toEqual({ holds: BEAT.holds, slackMs: 750 });
  });

  it("풀렸다 다시 붙든 지 0.2초 안에 당김 → 아깝게 늦은 것으로 센다. 한 번도 안 풀렸을 때·한참 뒤의 헛당김은 세지 않는다", () => {
    const early = startTug();
    run(BEAT, early, 100, () => 0.3);
    expect(stepTug(BEAT, early, 1.1, STEP)).toBe("late");
    expect(early.nears).toBe(0);
    const near = startTug();
    run(BEAT, near, 1400, () => 0.3);
    expect(stepTug(BEAT, near, 1.1, STEP)).toBe("late");
    expect(near.nears).toBe(1);
    const far = startTug();
    run(BEAT, far, 1600, () => 0.3);
    expect(stepTug(BEAT, far, 1.1, STEP)).toBe("late");
    expect(far.nears).toBe(0);
  });

  it("틈이 길어진 뒤에도 마구 당기는 손 → 가장 질긴 양말을 60초에 뽑지 못한다(100판에 열 판 아래)", () => {
    let wins = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      const rng = seeded(seed),
        hard = makeBeat(11, rng),
        beat = easedBeat(hard, 4),
        period = 200 + rng() * 500,
        tug = startTug();
      let clock = 0;
      const seen = run(beat, tug, 60000, () => {
        clock += STEP;
        return clock % period < period / 2 ? 1.2 : 0;
      });
      if (seen.includes("out")) wins += 1;
    }
    expect(wins).toBeLessThan(10);
  });

  it("느슨한 틈을 놓치고 막 붙들 때 당김 → 놓치지 않고 헛당김으로 알린다. 저쪽 박자는 그대로 흐르고, 잠깐 당김을 안 받는다", () => {
    const tug = startTug();
    tug.sinceMs = 100;
    expect(stepTug(BEAT, tug, 0.3, STEP)).toBe("none");
    expect(stepTug(BEAT, tug, 1.1, STEP)).toBe("late");
    expect(tug.sinceMs).toBe(100 + STEP * 2);
    expect(tug.deafMs).toBe(350);
    expect(stepTug(BEAT, tug, 0.3, STEP)).toBe("none");
    expect(stepTug(BEAT, tug, 1.1, STEP)).toBe("none");
    expect(tug.stage).toBe(0);
  });

  it("헛당긴 직후 느슨해져도 → 당김을 안 받는 동안은 안 뽑힌다", () => {
    const tug = { ...startTug(), sinceMs: 900, deafMs: 100 };
    expect(stepTug(BEAT, tug, 1.1, STEP)).toBe("none");
    expect(tug.stage).toBe(0);
  });

  it("틈이 길어진 뒤에도 끝까지 당긴 채 버티는 손 → 뽑지 못한다", () => {
    const hard = makeBeat(11, seeded(3)),
      beat = easedBeat(hard, 4),
      seen = run(beat, startTug(), 20000, () => 1.2);
    expect(seen).not.toContain("out");
  });
});

// 한 판(열두 켤레)을 처음부터 끝까지 도는 손. 잡는 데·걷는 데 드는 시간은 0 으로 친다(꼼수 손에게 가장 유리하게)
const SLIP_BLOCK_MS = 900,
  LIMIT_MS = 120000,
  TAP_MS = 32,
  QUICK_GAP_MS = 130;

/** 잡을 때마다 새로 만드는 손: 잡은 뒤 흐른 시간과 지금 박자를 보고 끄는 정도를 준다 */
type Hand = (beat: Beat, tug: Tug, sinceGrabMs: number) => number;

/** 화면을 안 보는 손: 잡자마자 빠르게 quick 번 당기고, 그 뒤로 periodMs 마다 한 번 톡 당긴다 */
function blindHand(quick: number, periodMs: number): () => Hand {
  return () => (_beat, _tug, sinceGrabMs) => {
    const quickEnd = quick * QUICK_GAP_MS,
      isQuick = sinceGrabMs < quickEnd,
      lastQuick = Math.max(0, quickEnd - QUICK_GAP_MS),
      into = isQuick ? sinceGrabMs % QUICK_GAP_MS : (sinceGrabMs - lastQuick) % periodMs,
      isFirst = !isQuick && sinceGrabMs - lastQuick < periodMs;
    if (isFirst && quick > 0) return 0.3;
    return into < TAP_MS ? 1.15 : 0.3;
  };
}

/** 보고 하는 손: 느슨해진 것을 본 지 lateMs 뒤에 톡 당긴다. 팽팽하면 늦추고 기다린다 */
function watchingHand(lateMs: number): () => Hand {
  return () => {
    let slackMs = 0;
    return (beat, tug) => {
      slackMs = isSlack(beat, tug) ? slackMs + STEP : 0;
      if (beat.holds.length === 0) return 1.15;
      return slackMs > lateMs && slackMs <= lateMs + TAP_MS ? 1.15 : 0.3;
    };
  };
}

/** 보고 하지만 느린 손: 느슨해지는 것을 본 지 lateMs 뒤에 (그새 다시 붙들었어도) 톡 당긴다 */
function slowHand(lateMs: number): () => Hand {
  return () => {
    let sinceSeenMs = -1;
    return (beat, tug) => {
      if (beat.holds.length === 0) return 1.15;
      const isWaiting = sinceSeenMs < 0;
      if (isWaiting && isSlack(beat, tug)) sinceSeenMs = 0;
      if (isWaiting) return 0.3;
      sinceSeenMs += STEP;
      const isTapping = sinceSeenMs > lateMs;
      if (sinceSeenMs > lateMs + TAP_MS) sinceSeenMs = -1;
      return isTapping ? 1.15 : 0.3;
    };
  };
}

/** 그 씨앗의 판을 그 손으로 돈다. 다 뽑는 데 걸린 시간(ms), 2분 안에 못 뽑으면 Infinity */
function playRound(seed: number, makeHand: () => Hand): number {
  const rng = seeded(seed);
  // 아깝게 늦은 수는 한 판 내내 쌓인다
  let clock = 0,
    nears = 0;
  for (let count = 0; count < 12; count += 1) {
    const hard = makeBeat(count, rng);
    let slips = 0,
      stage = 0,
      isOut = false;
    while (!isOut) {
      const tug = { ...startTug(), stage },
        hand = makeHand();
      let sinceGrabMs = 0,
        step: TugStep = "none";
      while (step !== "out" && step !== "slip") {
        const beat = easedBeat(hard, slips, nears + tug.nears),
          pull = hand(beat, tug, sinceGrabMs);
        step = stepTug(beat, tug, pull, STEP);
        clock += STEP;
        sinceGrabMs += STEP;
        if (clock > LIMIT_MS) return Infinity;
      }
      stage = tug.stage;
      nears += tug.nears;
      isOut = step === "out";
      if (!isOut) {
        slips += 1;
        clock += SLIP_BLOCK_MS;
      }
    }
  }
  return clock;
}

/** 씨앗 0..seeds-1 가운데 2분 안에 깬 판의 수 */
function clears(seeds: number, makeHand: () => Hand): number {
  let wins = 0;
  for (let seed = 0; seed < seeds; seed += 1) {
    const ms = playRound(seed, makeHand);
    if (ms < LIMIT_MS) wins += 1;
  }
  return wins;
}

describe("한 판을 도는 손", () => {
  it("디렉터의 꼼수 손(빠르게 5번 뒤 1.45초·1.25초 박자, 화면을 안 봄) → 2분 안에 못 깬다", () => {
    for (const periodMs of [1450, 1250]) {
      const hand = blindHand(5, periodMs);
      expect(clears(40, hand)).toBe(0);
    }
  });

  it("어떤 고정 박자(0.3~2.5초, 0.05초 간격)로도, 빠르게 n번 뒤 고정 박자로도 → 2분 안에 못 깬다", () => {
    for (const quick of [0, 3, 5, 8]) {
      for (let periodMs = 300; periodMs <= 2500; periodMs += 50) {
        const hand = blindHand(quick, periodMs),
          wins = clears(20, hand);
        expect(`${quick}번+${periodMs}ms: ${wins}`).toBe(`${quick}번+${periodMs}ms: 0`);
      }
    }
  });

  it("보고 하지만 손이 느린 손(0.75초 늦음 — 처음 틈보다 늦다) → 아깝게 늦은 것이 쌓여 틈이 길어지고, 어느 씨앗에서도 2분 안에 깬다", () => {
    const hand = slowHand(750);
    expect(clears(40, hand)).toBe(40);
  });

  it("보고 하는 손(잘하는 0.18초 · 서툰 0.4초 · 굼뜬 0.56초 늦음) → 어느 씨앗에서도 2분 안에 깬다", () => {
    for (const lateMs of [180, 400, 560]) {
      const hand = watchingHand(lateMs);
      expect(clears(40, hand)).toBe(40);
    }
  });
});

describe("당긴 손을 그대로 두는 손", () => {
  it("풀린 틈에 당기고 손을 그 자리에 둠 → 놓치지 않는다. 거기서 더 당기면 다음 번이 딸려 나온다", () => {
    const beat: Beat = { holds: [800, 800], slackMs: 600 },
      tug = startTug();
    let reach = 0.2;
    const seen: TugStep[] = [];
    for (let ms = 0; ms < 6000 && !seen.includes("out"); ms += 16) {
      // 풀린 것을 보고 0.25초 뒤에 지금 자리에서 한 번 더 끈다. 되돌리지 않는다
      const isOpen = isSlack(beat, tug) && tug.sinceMs % 1400 >= 800 + 250;
      if (isOpen && reach - tug.given < 1) reach += 1;
      const step = stepTug(beat, tug, reach, 16);
      if (step !== "none") seen.push(step);
    }
    expect(seen).toEqual(["yank", "out"]);
  });
});

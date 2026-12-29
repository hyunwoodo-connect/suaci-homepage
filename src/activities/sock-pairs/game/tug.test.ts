import { describe, expect, it } from "vitest";

import { seeded } from "./kinds";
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

  it("팽팽한데 끝까지 당기고 있음 → 놓친다, 뽑지 못한다", () => {
    const seen = run(BEAT, startTug(), 5000, () => 1.2);
    expect(seen).toContain("slip");
    expect(seen.every((step) => step === "slip" || step === "late")).toBe(true);
  });

  it("놓침 → 한 번 당긴 만큼을 잃는다", () => {
    const tug = startTug();
    run(BEAT, tug, 1200, reader(BEAT));
    expect(tug.stage).toBe(1);
    run(BEAT, tug, 700, () => 1.2);
    expect(tug.stage).toBe(0);
  });

  it("늦춘 채 가만히 있음 · 누르고만 있음 → 놓치지도 뽑지도 않는다", () => {
    for (const pull of [0, EASE_LINE]) expect(run(BEAT, startTug(), 8000, () => pull)).toEqual([]);
  });

  it("힘 → 붙들 때 차오르고, 풀리기 직전에 서서히 풀리고, 느슨할 때는 0 이다", () => {
    const at = (sinceMs: number) => tensionAt(BEAT, { stage: 0, sinceMs, strain: 0, pull: 0 });
    expect(at(0)).toBe(0);
    expect(at(200)).toBeLessThan(1);
    expect(at(500)).toBe(1);
    expect(at(700)).toBeLessThan(1);
    expect(at(700)).toBeGreaterThan(0);
    expect(at(900)).toBe(0);
  });

  it("박자 → 처음 둘은 버팀이 없고, 뒤로 갈수록 많이 버티고 빨리 풀린다. 판마다 다르다", () => {
    const first = makeBeat(1, seeded(1)),
      third = makeBeat(2, seeded(1)),
      last = makeBeat(11, seeded(1)),
      other = makeBeat(11, seeded(2));
    expect(first.holds).toEqual([]);
    expect(third.holds).toHaveLength(1);
    expect(last.holds).toHaveLength(3);
    expect(makeBeat(9, seeded(1)).holds).toHaveLength(3);
    expect(last.slackMs).toBeLessThan(third.slackMs);
    expect(Math.max(...last.holds)).toBeLessThan(Math.min(...third.holds) + 500);
    expect(other.holds).not.toEqual(last.holds);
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

  it("두 번 놓친 양말 → 느슨한 틈이 1.5배가 된다(한 번까지는 그대로)", () => {
    expect(easedBeat(BEAT, 1)).toBe(BEAT);
    expect(easedBeat(BEAT, 2)).toEqual({ holds: BEAT.holds, slackMs: 750 });
  });

  it("네 번 놓친 양말 → 느슨한 틈이 2배가 된다(아주 굼뜬 손도 끝내 뽑는다)", () => {
    expect(easedBeat(BEAT, 3)).toEqual({ holds: BEAT.holds, slackMs: 750 });
    expect(easedBeat(BEAT, 4)).toEqual({ holds: BEAT.holds, slackMs: 1000 });
    expect(easedBeat(BEAT, 9)).toEqual({ holds: BEAT.holds, slackMs: 1000 });
  });

  it("틈이 길어진 뒤에도 마구 당기는 손 → 가장 질긴 양말을 60초에 뽑지 못한다(100판에 열 판 아래)", () => {
    let wins = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      const rng = seeded(seed),
        hard = makeBeat(11, rng),
        beat = easedBeat(hard, 2),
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

  it("틈이 2배가 된 뒤에도 마구 당기는 손 → 가장 질긴 양말을 60초에 뽑지 못한다(100판에 열 판 아래)", () => {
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

  it("느슨한 틈을 놓치고 막 붙들 때 당김 → 놓치지는 않지만 헛당김으로 알린다(늦는 손도 틈이 길어진다)", () => {
    const tug = startTug();
    tug.sinceMs = 100;
    expect(stepTug(BEAT, tug, 0.3, STEP)).toBe("none");
    expect(stepTug(BEAT, tug, 1.1, STEP)).toBe("late");
    expect(tug.sinceMs).toBe(0);
    expect(stepTug(BEAT, tug, 1.1, STEP)).toBe("none");
    expect(tug.stage).toBe(0);
  });

  it("틈이 길어진 뒤에도 끝까지 당긴 채 버티는 손 → 뽑지 못한다", () => {
    const hard = makeBeat(11, seeded(3)),
      beat = easedBeat(hard, 2),
      seen = run(beat, startTug(), 20000, () => 1.2);
    expect(seen).not.toContain("out");
  });
});

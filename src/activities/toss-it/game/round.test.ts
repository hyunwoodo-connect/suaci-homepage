import { describe, expect, it } from "vitest";

import type { Throw } from "./flick";
import type { Round, RoundEvent } from "./round";
import {
  FETCH_SECONDS,
  SCORE_SECONDS,
  SHIFT_SECONDS,
  beginRound,
  catAct,
  startRound,
  stepRound,
} from "./round";
import { SPOTS, spotAt } from "./stages";
import { CASUAL, EXPERT, dice, play, solve } from "./testing/player";

const TICK = 1 / 60;
const GOAL = SPOTS.length;

/** 던지고 결과가 날 때까지 돌린다 */
function toss(round: Round, input: Throw): RoundEvent[] {
  const seen = stepRound(round, TICK, input);
  for (let i = 0; i < 900 && round.phase === "fly"; i += 1)
    seen.push(...stepRound(round, TICK, null));
  return seen;
}

function run(round: Round, seconds: number, input: Throw | null = null): RoundEvent[] {
  const seen: RoundEvent[] = [];
  let pending = input;
  for (let t = 0; t < seconds; t += TICK) {
    seen.push(...stepRound(round, TICK, pending));
    pending = null;
  }
  return seen;
}

/** 다음 종이를 쥘 때까지 기다린다 */
function untilAim(round: Round) {
  for (let i = 0; i < 600 && round.phase !== "aim" && round.phase !== "done"; i += 1)
    stepRound(round, TICK, null);
}

const WILD: Throw = { yaw: 0.42, power: 0 };

describe("stepRound", () => {
  it("첫 손짓 전에는 → 아무 일도 없다", () => {
    const round = startRound(GOAL);
    expect(run(round, 3)).toEqual([]);
    expect(round.phase).toBe("ready");
  });

  it("처음 자리는 곧게만 밀면 → 세기가 한참 달라도 들어간다(첫 손짓이 첫 성공)", () => {
    const ideal = solve(startRound(GOAL));
    expect(ideal.yaw).toBe(0);
    for (const off of [-0.055, -0.03, 0, 0.03, 0.055]) {
      const round = startRound(GOAL);
      toss(round, { yaw: 0.015, power: ideal.power + off });
      expect(round.made, `세기 ${off}`).toBe(1);
    }
  });

  it("들어가면 → 통이 다음 자리로 가고 연속이 쌓인다", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    untilAim(round);
    expect(round.at).toBe(1);
    toss(round, solve(round));
    expect(round.combo).toBe(2);
    expect(round.bestCombo).toBe(2);
  });

  it("빗나가면 → 자리는 그대로, 연속만 끊기고 곧 다음 종이", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    untilAim(round);
    const seen = toss(round, WILD);
    expect(seen.some((e) => e.type === "miss")).toBe(true);
    expect(round.at).toBe(1);
    expect(round.made).toBe(1);
    expect(round.combo).toBe(0);
    expect(round.phase).toBe("fetch");
    run(round, FETCH_SECONDS + 0.05);
    expect(round.phase).toBe("aim");
  });

  it("살짝 빗나가면 → '아깝다'로 알린다", () => {
    const round = startRound(GOAL);
    const aimed = solve(round);
    const seen = toss(round, { yaw: aimed.yaw + 0.12, power: aimed.power });
    const miss = seen.find((e) => e.type === "miss");
    expect(miss?.type === "miss" && miss.isNear).toBe(true);
  });

  it("종이를 구기는 동안 한 손짓은 → 쥐자마자 나간다", () => {
    const round = startRound(GOAL);
    toss(round, WILD);
    expect(round.phase).toBe("fetch");
    const seen = run(round, FETCH_SECONDS + 0.05, { yaw: 0, power: 0.3 });
    expect(seen.some((e) => e.type === "throw")).toBe(true);
    expect(round.throws).toBe(2);
  });

  it("날아가는 동안에는 → 다음 종이를 던질 수 없다", () => {
    const round = startRound(GOAL);
    stepRound(round, TICK, WILD);
    run(round, 0.3, WILD);
    expect(round.throws).toBe(1);
  });

  it("통이 옮겨 가기 전에 한 손짓은 → 버린다(옛 자리를 본 것)", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    expect(round.phase).toBe("score");
    run(round, SCORE_SECONDS + FETCH_SECONDS + 0.1, WILD);
    expect(round.throws).toBe(1);
    expect(round.phase).toBe("aim");
  });

  it("보고서가 바뀌면 → 변주가 들어올 틈이 있다", () => {
    const round = startRound(GOAL);
    for (let i = 0; i < 2; i += 1) {
      untilAim(round);
      toss(round, solve(round));
    }
    const seen = run(round, SCORE_SECONDS + 0.05);
    const move = seen.find((e) => e.type === "move");
    expect(move?.type === "move" && move.isNewReport).toBe(true);
    expect(round.phase).toBe("shift");
    run(round, SHIFT_SECONDS);
    expect(round.phase).toBe("fetch");
  });

  it("목표를 채우면 → 그 자리에서 한 번만 끝난다", () => {
    const round = startRound(1);
    const seen = toss(round, solve(round));
    expect(seen.filter((e) => e.type === "clear")).toHaveLength(1);
    expect(seen.at(-1)?.type).toBe("clear");
    expect(round.phase).toBe("done");
    expect(run(round, 2, WILD)).toEqual([]);
  });

  it("끝없이 놀 때는 → 목표를 넘어도 이어진다", () => {
    const round = startRound(null, GOAL);
    for (let i = 0; i < 4; i += 1) {
      untilAim(round);
      for (let tries = 0; tries < 30 && round.made === i; tries += 1) {
        toss(round, solve(round));
        untilAim(round);
      }
    }
    expect(round.made).toBe(4);
    expect(round.phase).not.toBe("done");
  });

  it("모든 자리는 → 넣을 수 있다", () => {
    for (let at = 0; at < GOAL + 30; at += 1) {
      const round = startRound(null, at);
      beginRound(round);
      let isMade = false;
      for (let tries = 0; tries < 40 && !isMade; tries += 1) {
        toss(round, solve(round));
        isMade = round.made > 0;
        if (!isMade) untilAim(round);
      }
      expect(isMade, `자리 ${at}`).toBe(true);
    }
  });
});

describe("catAct", () => {
  it("고양이는 뛰어들기 전에 꼭 예고한다", () => {
    const spot = SPOTS.find((s) => s.hasCat) ?? spotAt(0);
    const acts: string[] = [];
    for (let t = 0; t < 9; t += 0.05) {
      const { act } = catAct(spot, t);
      if (acts.at(-1) !== act) acts.push(act);
    }
    expect(acts.slice(0, 4)).toEqual(["away", "warn", "in", "away"]);
  });
});

describe("한 판의 길이", () => {
  it("판정을 다 아는 봇이 쉬지 않고 던져도 → 30초 안에는 못 깬다", () => {
    const round = startRound(GOAL);
    beginRound(round);
    let time = 0;
    while (round.phase !== "done" && time < 200) {
      const input = round.phase === "aim" ? solve(round) : null;
      stepRound(round, TICK, input);
      time += TICK;
    }
    expect(round.phase).toBe("done");
    expect(time).toBeGreaterThan(32);
  });

  it("어떤 던지기도 → 가장 가까운 통까지 1.1초는 난다(시간들의 합이 30초를 넘는 까닭)", () => {
    let fastest = 9;
    for (let power = 0; power <= 1; power += 0.02) {
      const round = startRound(GOAL);
      const seen = stepRound(round, TICK, { yaw: 0, power });
      let flown = 0;
      while (round.phase === "fly") {
        seen.push(...stepRound(round, TICK, null));
        flown += TICK;
      }
      if (seen.some((e) => e.type === "goal")) fastest = Math.min(fastest, flown);
    }
    const fixed = (GOAL - 1) * (SCORE_SECONDS + FETCH_SECONDS) + 5 * SHIFT_SECONDS;
    expect(fastest).toBeGreaterThan(1.1);
    expect(fixed + GOAL * fastest).toBeGreaterThan(30);
  });

  it("아무렇게나 마구 던지면 → 30초에 반도 못 넣는다", () => {
    const roll = dice(7);
    const round = startRound(GOAL);
    for (let t = 0; t < 30; t += TICK) {
      const input = { yaw: roll() * 0.8 - 0.4, power: roll() };
      stepRound(round, TICK, input);
    }
    expect(round.made).toBeLessThan(GOAL / 2);
  });

  it("처음 해 보는 보통 사람은 → 55~95초에 깬다", () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 24; seed += 1) {
      const result = play(startRound(GOAL), CASUAL, dice(seed));
      times.push(result.seconds);
    }
    const mean = times.reduce((sum, t) => sum + t, 0) / times.length;
    expect(mean).toBeGreaterThan(55);
    expect(mean).toBeLessThan(95);
  });

  it("잘하는 사람은 → 눈에 띄게 빨리(40~60초) 깬다", () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 24; seed += 1) {
      const result = play(startRound(GOAL), EXPERT, dice(seed));
      times.push(result.seconds);
    }
    const mean = times.reduce((sum, t) => sum + t, 0) / times.length;
    expect(mean).toBeGreaterThan(38);
    expect(mean).toBeLessThan(60);
  });
});

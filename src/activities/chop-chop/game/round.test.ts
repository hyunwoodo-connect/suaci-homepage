import { describe, expect, it } from "vitest";

import { CHOP_CHOP_GOAL } from "../goal";
import type { Round, RoundEvent } from "./round";
import { freeRound, startRound, stepRound, tapRound } from "./round";
import type { Kind, Side } from "./rules";
import {
  ARRIVE_FAST,
  ARRIVE_SLOW,
  ARRIVE_TOP,
  FULL_TEMPO,
  GOAL,
  GOLD_EVERY,
  PERCH_SECONDS,
  SCARED_SECONDS,
  STUCK_SECONDS,
  WIGGLE_MOST,
  arriveSeconds,
  hitsOf,
} from "./rules";

const STEP = 1 / 60;

/** 그루터기에 kind 통나무를 올려 둔 판(옹이는 knot 쪽) */
function roundWith(kind: Kind, knot: Side | 0, wood = 5): Round {
  const round = startRound(7);
  round.log = { kind, knot };
  round.born = kind;
  round.hitsLeft = hitsOf(kind);
  round.wood = wood;
  return round;
}

/** seconds 동안 걸음을 옮기며 일어난 일을 모은다 */
function run(round: Round, seconds: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let time = 0; time < seconds; time += STEP) events.push(...stepRound(round, STEP));
  return events;
}

function types(events: readonly RoundEvent[]): string[] {
  return events.map((event) => event.type);
}

/** 옹이의 반대쪽 */
function safeSide(round: Round): Side {
  return round.log.knot === 1 ? -1 : 1;
}

describe("round", () => {
  it("목표: 시작 화면이 말하는 수와 판정의 수가 같다", () => {
    expect(CHOP_CHOP_GOAL.count).toBe(GOAL);
  });

  it("첫 통나무는 이미 그루터기에 있고 어느 쪽을 눌러도 쪼개진다", () => {
    for (const side of [-1, 1] as const) {
      const round = startRound(3);
      expect(round.phase).toBe("ready");
      const events = tapRound(round, side);
      expect(types(events)).toEqual(["split", "arrive"]);
      expect(round.wood).toBe(1);
    }
  });

  it("옹이의 반대쪽을 치면 → 한 번에 쪼개진다", () => {
    const round = roundWith("knot", -1);
    const events = tapRound(round, 1);
    expect(events[0]).toMatchObject({ type: "split", side: 1, worth: 1 });
    expect(round.wood).toBe(6);
    expect(round.combo).toBe(1);
  });

  it("옹이 쪽을 치면 → 도끼가 박혀 잠깐 멈추고 박자가 반으로 준다(장작은 그대로)", () => {
    const round = roundWith("knot", -1);
    round.combo = 6;
    const events = tapRound(round, -1);
    expect(types(events)).toContain("stuck");
    expect(round.phase).toBe("stuck");
    expect(round.wood).toBe(5);
    expect(round.combo).toBe(3);
    const later = run(round, STUCK_SECONDS + 0.05);
    expect(types(later)).toContain("free");
    expect(round.phase).toBe("ready");
  });

  it("박힌 도끼를 마구 흔들면 → 더 늦게 빠진다(상한까지만)", () => {
    const round = roundWith("knot", 1);
    tapRound(round, 1);
    for (let i = 0; i < 40; i += 1) tapRound(round, -1);
    expect(round.phaseSpan).toBeCloseTo(STUCK_SECONDS + WIGGLE_MOST, 5);
    run(round, STUCK_SECONDS + WIGGLE_MOST - 0.3);
    expect(round.phase).toBe("stuck");
  });

  it("같은 통나무에 두 번 박히면 → 옹이가 떨어져 나가 어느 쪽이든 쪼개진다", () => {
    const round = roundWith("knot", 1);
    tapRound(round, 1);
    run(round, STUCK_SECONDS + 0.05);
    tapRound(round, 1);
    const events = run(round, STUCK_SECONDS + 0.05);
    expect(events).toContainEqual({ type: "free", isKnotGone: true });
    expect(round.log.knot).toBe(0);
    expect(types(tapRound(round, 1))).toContain("split");
  });

  it("통나무를 연달아 둘 그르치면 → 다음 옹이 통나무가 맨 통나무로 바뀐다", () => {
    const round = roundWith("knot", 1);
    round.queue = [
      { kind: "knot", knot: 1 },
      { kind: "knot", knot: 1 },
    ];
    tapRound(round, 1);
    run(round, STUCK_SECONDS + 0.05);
    tapRound(round, -1);
    run(round, ARRIVE_SLOW + 0.05);
    const events = tapRound(round, 1);
    expect(types(events)).toContain("ease");
    expect(round.queue[0]).toEqual({ kind: "plain", knot: 0 });
  });

  it("굵은 통나무는 두 번 쳐야 쪼개지고 장작 둘이 된다", () => {
    const round = roundWith("thick", -1);
    expect(types(tapRound(round, 1))).toEqual(["crack"]);
    expect(round.wood).toBe(5);
    run(round, 0.3);
    expect(types(tapRound(round, 1))).toContain("split");
    expect(round.wood).toBe(7);
  });

  it("젖은 통나무는 내려앉아 반 바퀴 돈 뒤에 칠 수 있다(미리 누른 것은 돌고 나서 친다)", () => {
    const round = startRound(5);
    round.queue[0] = { kind: "wet", knot: 1 };
    tapRound(round, 1);
    expect(round.phase).toBe("arrive");
    // 돌기 전에는 옹이가 왼쪽으로 보인다 — 거기에 속아 오른쪽을 미리 누르면 박힌다
    tapRound(round, 1);
    const events = run(round, ARRIVE_SLOW + 0.5);
    expect(types(events)).toEqual(["land", "slip", "stuck"]);
  });

  it("다람쥐가 앉아 있을 때 치면 → 장작을 하나 뺏기고 놀라 멈춘다", () => {
    const round = roundWith("squirrel", -1);
    round.phase = "perch";
    round.phaseLeft = PERCH_SECONDS;
    const events = tapRound(round, 1);
    expect(events).toContainEqual({ type: "scare", isStolen: true });
    expect(round.wood).toBe(4);
    expect(round.phase).toBe("scared");
    run(round, SCARED_SECONDS + 0.05);
    expect(round.phase).toBe("ready");
    expect(round.log.kind).toBe("knot");
  });

  it("장작이 없으면 다람쥐도 가져갈 것이 없다", () => {
    const round = roundWith("squirrel", -1, 0);
    round.phase = "perch";
    round.phaseLeft = PERCH_SECONDS;
    tapRound(round, 1);
    expect(round.wood).toBe(0);
  });

  it("다람쥐를 기다리면 → 뛰어내리고, 그 직전에 누른 것은 떠나자마자 친다", () => {
    const round = roundWith("squirrel", -1);
    round.phase = "perch";
    round.phaseLeft = PERCH_SECONDS;
    run(round, PERCH_SECONDS - 0.1);
    expect(types(tapRound(round, 1))).toEqual(["hold"]);
    const events = run(round, 0.2);
    expect(types(events).slice(0, 2)).toEqual(["leave", "split"]);
    expect(round.stolen).toBe(0);
  });

  it("이어 쪼갤수록 다음 통나무가 빨리 온다", () => {
    expect(arriveSeconds(0)).toBeCloseTo(ARRIVE_SLOW, 5);
    expect(arriveSeconds(FULL_TEMPO)).toBeCloseTo(ARRIVE_FAST, 5);
    expect(arriveSeconds(18)).toBeLessThan(ARRIVE_FAST);
    expect(arriveSeconds(99)).toBeCloseTo(ARRIVE_TOP, 5);
    expect(arriveSeconds(6)).toBeLessThan(arriveSeconds(2));
  });

  it("오는 중에 미리 누르면 → 내려앉자마자 친다", () => {
    const round = startRound(9);
    tapRound(round, 1);
    const side = safeSide(round);
    expect(types(tapRound(round, side))).toEqual(["hold"]);
    const events = run(round, ARRIVE_SLOW + 0.02);
    expect(types(events).slice(0, 2)).toEqual(["land", "split"]);
  });

  it("열 번 이어 쪼개면 → 기다리는 줄에 금빛 장작(셋어치)이 온다", () => {
    const round = startRound(11);
    let gold = 0;
    for (let guard = 0; guard < 2000 && round.splits < GOLD_EVERY + 4; guard += 1) {
      const isPerched = round.log.kind === "squirrel";
      const events = round.phase === "ready" && !isPerched ? tapRound(round, safeSide(round)) : [];
      events.push(...stepRound(round, STEP));
      gold += events.filter((event) => event.type === "gold").length;
    }
    expect(gold).toBe(1);
  });

  it("다 모으면 → 그 순간 한 번만 깨지고, 그 뒤로는 눌러도 아무 일이 없다", () => {
    const round = roundWith("knot", -1, GOAL - 1);
    const events = tapRound(round, 1);
    expect(types(events)).toEqual(["split", "clear"]);
    expect(events[0]).toMatchObject({ isLast: true });
    expect(round.phase).toBe("done");
    expect(tapRound(round, 1)).toEqual([]);
    expect(run(round, 2)).toEqual([]);
  });

  it("아무것도 안 하면 → 장작은 늘지 않는다", () => {
    const round = startRound(2);
    const events = run(round, 30);
    expect(events).toEqual([]);
    expect(round.wood).toBe(0);
  });

  it("계속 놀기: 깬 판을 이으면 → 다음 통나무가 오고 끝없이 팬다", () => {
    const round = roundWith("knot", -1, GOAL - 1);
    tapRound(round, 1);
    expect(types(freeRound(round))).toEqual(["arrive"]);
    for (let guard = 0; guard < 4000 && round.wood < GOAL + 20; guard += 1) {
      const isPerched = round.log.kind === "squirrel";
      if (round.phase === "ready" && !isPerched) tapRound(round, safeSide(round));
      stepRound(round, STEP);
    }
    expect(round.wood).toBeGreaterThanOrEqual(GOAL + 20);
    expect(round.phase).not.toBe("done");
  });

  it("프레임이 길어도(초당 20번) 판은 시계만큼 간다", () => {
    const smooth = startRound(4),
      choppy = startRound(4);
    tapRound(smooth, 1);
    tapRound(choppy, 1);
    for (let i = 0; i < 60; i += 1) stepRound(smooth, 1 / 60);
    for (let i = 0; i < 20; i += 1) stepRound(choppy, 1 / 20);
    expect(choppy.phase).toBe(smooth.phase);
  });
});

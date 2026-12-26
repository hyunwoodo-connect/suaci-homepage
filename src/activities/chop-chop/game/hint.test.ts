import { describe, expect, it } from "vitest";

import { cueFor } from "./hint";
import { freeRound, startRound, stepRound, tapRound } from "./round";

const STEP = 1 / 60;

describe("hint", () => {
  it("첫 통나무들: 오른쪽·왼쪽·오른쪽을 번갈아 보여 준다", () => {
    const round = startRound(1);
    const sides: number[] = [];
    for (let guard = 0; guard < 600 && round.logNo < 3; guard += 1) {
      const cue = cueFor(round);
      if (round.phase === "ready" && cue) {
        sides.push(cue.side);
        tapRound(round, cue.side);
      }
      stepRound(round, STEP);
    }
    expect(sides).toEqual([1, -1, 1]);
  });

  it("손 그림대로만 하면 → 한 번도 박히지 않고 뺏기지도 않는다", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const round = startRound(seed);
      for (let guard = 0; guard < 3000 && round.logNo < 30; guard += 1) {
        const cue = cueFor(round);
        const canTap = round.phase === "ready" || round.phase === "arrive";
        if (cue && !cue.isWaiting && canTap && round.held === 0) tapRound(round, cue.side);
        // 손 그림이 없는 통나무는 옹이를 보고 친다(손 그림을 따르는 것과 상관없다)
        const side = round.log.knot === 1 ? -1 : 1;
        if (!cue && round.phase === "ready") tapRound(round, side);
        stepRound(round, STEP);
      }
      expect(round.stucks).toBe(0);
      expect(round.stolen).toBe(0);
    }
  });

  it("다람쥐가 앉아 있는 동안은 기다리라고 한다", () => {
    const round = startRound(1);
    round.log = { kind: "squirrel", knot: 1 };
    round.born = "squirrel";
    round.phase = "perch";
    round.phaseLeft = 0.6;
    expect(cueFor(round)).toEqual({ side: -1, isWaiting: true });
    round.phaseLeft = 0.1;
    expect(cueFor(round)).toEqual({ side: -1, isWaiting: false });
  });

  it("익힌 종류에는 뜨지 않다가, 그 통나무를 그르치면 답을 보여 준다", () => {
    const round = startRound(1);
    round.log = { kind: "knot", knot: 1 };
    round.born = "knot";
    round.seen.knot = 9;
    round.logNo = 20;
    expect(cueFor(round)).toBeNull();
    tapRound(round, 1);
    expect(cueFor(round)).toEqual({ side: -1, isWaiting: false });
  });

  it("계속 놀기에는 손 그림이 없다", () => {
    const round = startRound(1);
    freeRound(round);
    expect(cueFor(round)).toBeNull();
  });
});

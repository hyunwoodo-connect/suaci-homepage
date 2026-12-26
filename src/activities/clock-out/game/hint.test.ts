import { describe, expect, it } from "vitest";

import { FLOORS } from "./floors";
import { adviceOf, cueOf } from "./hint";
import { startRound, stepRound } from "./round";

const DT = 1 / 60;

describe("adviceOf", () => {
  it("앞이 비었다 → 누르라고 한다", () => {
    const round = startRound(FLOORS[0]);
    expect(adviceOf(round)).toBe("press");
  });

  it("앞의 눈이 돌아보려 한다 → 떼라고 하고, 딴 데를 보면 다시 누르라고 한다", () => {
    const round = startRound(FLOORS[0]);
    for (let t = 0; t < 1.5; t += DT) stepRound(round, true, DT);
    expect(round.isBalking).toBe(true);
    expect(adviceOf(round)).toBe("release");
    // 손을 떼고 기다리면 첫 책상이 2.4초에 딴 데를 본다
    for (let t = 1.5; t < 2.5; t += DT) stepRound(round, false, DT);
    expect(adviceOf(round)).toBe("press");
  });

  it("들킨 뒤 손을 떼지 않았다 → 떼라고 한다", () => {
    const round = startRound(FLOORS[1]);
    round.mustRelease = true;
    expect(adviceOf(round)).toBe("release");
  });
});

describe("손 그림만 따라 하는 사람", () => {
  /** 그림을 lag 초 늦게 따라 한다. 들킨 횟수 */
  function follow(lag: number): number {
    const round = startRound(FLOORS[0]);
    const seen: boolean[] = [];
    const behind = Math.round(lag / DT);
    let caught = 0;
    for (let t = 0; t < 40 && round.mode !== "arrived"; t += DT) {
      seen.push(adviceOf(round) === "press");
      const isHeld = seen[seen.length - 1 - behind] ?? true;
      const events = stepRound(round, isHeld, DT);
      caught += events.filter((event) => event.type === "caught").length;
    }
    expect(round.mode, `늦기 ${lag}`).toBe("arrived");
    return caught;
  }

  it("바로 따라 하든 0.4초 늦든 → 5층을 한 번도 들키지 않고 지난다", () => {
    for (const lag of [0, 0.1, 0.2, 0.3, 0.4]) expect(follow(lag), `늦기 ${lag}`).toBe(0);
  });

  it("쉬는 박자가 곧 끝난다 → 토막을 다 건널 수 없으니 누르라고 하지 않는다", () => {
    const round = startRound(FLOORS[0]);
    // 첫 책상은 2.4초부터 4.1초까지 딴 데를 본다. 3.9초에는 3.2m 를 건널 시간이 없다
    for (let t = 0; t < 3.9; t += DT) stepRound(round, false, DT);
    round.s = 2.1;
    expect(round.gazes[0].state).toBe("rest");
    expect(adviceOf(round)).toBe("release");
  });
});

describe("cueOf", () => {
  it("배우는 중 → 늘 보이고, 손이 다르게 하고 있으면 또렷하다", () => {
    const round = startRound(FLOORS[0]);
    expect(cueOf(round, false, true)).toEqual({ advice: "press", isLoud: true });
    expect(cueOf(round, true, true)).toEqual({ advice: "press", isLoud: false });
  });

  it("다 배웠다 → 보이지 않는다. 들킨 뒤 누르고만 있으면 떼라고 나온다", () => {
    const round = startRound(FLOORS[1]);
    expect(cueOf(round, true, false)).toBeNull();
    round.mustRelease = true;
    expect(cueOf(round, true, false)).toEqual({ advice: "release", isLoud: true });
    expect(cueOf(round, false, false)).toBeNull();
  });
});

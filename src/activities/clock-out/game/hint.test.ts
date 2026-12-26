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
    for (let t = 1.5; t < 2.6; t += DT) stepRound(round, false, DT);
    expect(adviceOf(round)).toBe("press");
  });

  it("들킨 뒤 손을 떼지 않았다 → 떼라고 한다", () => {
    const round = startRound(FLOORS[1]);
    round.mustRelease = true;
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

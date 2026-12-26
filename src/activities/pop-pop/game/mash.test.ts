import { describe, expect, it } from "vitest";

import type { Round } from "./round";
import { lift, startRound, step, touch } from "./round";
import { COLS, ROWS } from "./sheets";

/** 마구 문지르는 손: 판 위를 지그재그로 훑고(sweep: 위아래로 오가는 빠르기), 가끔 손을 뗀다. 테이프도 큰 방울도 고양이도 모른다 */
function mash(sweep: number, limit: number): { seconds: number; marks: string[]; round: Round } {
  const round = startRound(333, 1);
  const dt = 1 / 60,
    marks: string[] = [];
  let time = 0,
    sheet = 0;
  while (round.mode !== "done" && time < limit) {
    time += dt;
    const isUp = time % 2.5 < 0.12;
    const u = COLS / 2 + (COLS / 2 + 0.6) * Math.sin(time * 9),
      v = ROWS / 2 + (ROWS / 2 + 0.3) * Math.sin(time * sweep);
    if (isUp) lift(round);
    else touch(round, { u, v });
    step(round, dt);
    if (round.sheet !== sheet) {
      sheet = round.sheet;
      marks.push(`${sheet}:${time.toFixed(0)}`);
    }
  }
  return { seconds: time, marks, round };
}

describe("마구 문지르기", () => {
  it("아무것도 모르고 문지르기만 해도 끝까지 깬다 — 다만 30초 안에는 못 깬다", () => {
    for (const sweep of [0.7, 1.1, 1.9]) {
      const run = mash(sweep, 400);
      console.info(
        `mash ${sweep}: ${run.seconds.toFixed(1)}초 ${run.marks.join(" ")} 혼남 ${run.round.scolds}`,
      );
      expect(run.round.mode).toBe("done");
      expect(run.seconds).toBeGreaterThan(30);
      expect(run.seconds).toBeLessThan(150);
    }
  });
});

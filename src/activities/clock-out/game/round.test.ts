import { describe, expect, it } from "vitest";

import type { Floor } from "./floors";
import type { Round, RoundEvent } from "./round";
import { CAUGHT_SECONDS, startRound, stepRound } from "./round";

const DT = 1 / 60;
/** 책상 하나: 1.7초까지 딴 데를 보고, 2.3초부터 3.6초까지 4.4~7.6m 를 본다 */
const FLOOR: Floor = {
  label: "5",
  length: 10,
  tempo: 1,
  watchers: [{ kind: "desk", at: 6, side: 1, offset: 0 }],
};

/** seconds 초 동안 누르거나(isHeld) 떼고 있는다 */
function run(round: Round, isHeld: boolean, seconds: number): RoundEvent["type"][] {
  const types: RoundEvent["type"][] = [];
  for (let t = 0; t < seconds; t += DT)
    for (const event of stepRound(round, isHeld, DT)) types.push(event.type);
  return types;
}

describe("stepRound", () => {
  it("보는 동안 걷는다 → 들키고, 그 눈 앞으로 돌아간다", () => {
    const round = startRound(FLOOR);
    expect(run(round, true, 2.6)).toContain("caught");
    expect(run(round, true, CAUGHT_SECONDS + 0.1)).toContain("return");
    expect(round.s).toBeLessThan(4.4);
  });

  it("들킨 손을 떼지 않는다 → 다시 걷지 않는다. 뗐다 누르면 걷는다", () => {
    const round = startRound(FLOOR);
    run(round, true, 2.6 + CAUGHT_SECONDS + 0.1);
    const was = round.s;
    run(round, true, 0.5);
    expect(round.s).toBe(was);
    run(round, false, 0.1);
    run(round, true, 0.2);
    expect(round.s).toBeGreaterThan(was);
  });

  it("보기 직전에 숨는다 → 들키지 않고, 아슬아슬해서 더 빨리 걷는다", () => {
    const round = startRound(FLOOR);
    run(round, true, 2.1);
    const types = run(round, false, 1.7);
    expect(types).toContain("dodge");
    expect(types).not.toContain("caught");
    const was = round.s;
    run(round, true, 0.5);
    expect(round.s - was).toBeGreaterThan(2.7 * 0.5 * 1.3);
  });

  it("일찌감치 숨어 있었다 → 아슬아슬한 것이 아니다", () => {
    const round = startRound(FLOOR);
    run(round, true, 1.7);
    run(round, false, 0.1);
    round.hiddenFor = 1;
    expect(run(round, false, 1.7)).not.toContain("dodge");
  });

  it("엘리베이터에 닿는다 → 한 번만 도착하고 더 가지 않는다", () => {
    const round = startRound({ ...FLOOR, watchers: [] });
    const types = run(round, true, 6);
    expect(types.filter((type) => type === "arrive")).toHaveLength(1);
    expect(round.s).toBe(10);
  });

  it("보는 동안 톡톡 두드린다 → 유예가 이어지지 않고 들킨다", () => {
    const round = startRound(FLOOR);
    const [first] = FLOOR.watchers;
    round.s = first.at;
    let isCaught = false;
    for (let frame = 0; frame < 60 * 12 && !isCaught; frame += 1) {
      round.s = first.at;
      const isHeld = frame % 10 < 8;
      const events = stepRound(round, isHeld, 1 / 60);
      isCaught = events.some((event) => event.type === "caught");
    }
    expect(isCaught).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import type { Floor } from "./floors";
import type { Round, RoundEvent } from "./round";
import { FLOORS } from "./floors";
import { BOOST_TOP, CAUGHT_SECONDS, WALK_SPEED, graceOf, startRound, stepRound } from "./round";

const DT = 1 / 60;
/** 책상 하나: 1.7초까지 딴 데를 보고, 2.3초부터 3.6초까지 4.4~7.6m 를 본다 */
const FLOOR: Floor = {
  label: "5",
  length: 10,
  tempo: 1,
  isLesson: false,
  watchers: [{ kind: "desk", at: 6, side: 1, offset: 0 }],
};
/** 배우는 층: 책상이 1.2초에 돌아보려 하고 1.8초부터 3.1초까지 본다 — 누르고만 오면 1.5초에 그 앞에 닿는다 */
const LESSON: Floor = {
  ...FLOOR,
  isLesson: true,
  watchers: [{ kind: "desk", at: 6, side: 1, offset: 0.5 }],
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

  it("배우는 층에서 누르고만 있는다 → 보는 토막 앞에 멈춰 서고, 보는 동안에는 들키지도 지나가지도 못한다", () => {
    const round = startRound(LESSON);
    const types = run(round, true, 3);
    expect(types).toContain("balk");
    expect(types).not.toContain("caught");
    expect(round.isBalking).toBe(true);
    expect(round.isHidden).toBe(false);
    expect(round.s).toBeLessThan(4.4);
  });

  it("멈춰 선 채 누르고만 있는다 → 눈이 딴 데를 보고 0.6초 지나면 저절로 다시 걷는다(영영 서 있지 않는다)", () => {
    const round = startRound(LESSON);
    // 책상은 3.1초부터 딴 데를 본다
    run(round, true, 3.5);
    expect(round.isBalking).toBe(true);
    run(round, true, 0.4);
    expect(round.isBalking).toBe(false);
    expect(round.s).toBeGreaterThan(4.1);
  });

  it("같은 눈에 두 번 들킨다 → 세 번째부터 그 눈이 더 오래 봐준다. 다른 눈은 그대로", () => {
    const floor: Floor = {
      ...FLOOR,
      watchers: [...FLOOR.watchers, { kind: "desk", at: 14, side: 1, offset: 0 }],
    };
    const round = startRound(floor);
    const first = graceOf(round, 0);
    round.catches[0] = 2;
    expect(graceOf(round, 0)).toBeGreaterThan(first + 0.2);
    expect(graceOf(round, 1)).toBe(first);
    round.catches[0] = 40;
    expect(graceOf(round, 0)).toBeLessThan(1.5);
  });

  it("들킨다 → 그 눈의 들킨 횟수가 는다", () => {
    const round = startRound(FLOOR);
    run(round, true, 2.6);
    expect(round.catches).toEqual([1]);
  });

  it("멈춰 선 뒤 손을 뗀다 → 상자를 쓰고, 눈이 딴 데를 볼 때 누르면 지나간다", () => {
    const round = startRound(LESSON);
    run(round, true, 2.5);
    expect(run(round, false, 1.3)).toContain("hide");
    // 3.8초: 책상은 3.1초부터 다시 딴 데를 본다
    const types = run(round, true, 1.4);
    expect(types).not.toContain("balk");
    expect(types).not.toContain("caught");
    expect(round.s).toBeGreaterThan(7.6);
  });

  it("배우는 층이 아니다 → 멈춰 서지 않는다", () => {
    const round = startRound(FLOOR);
    expect(run(round, true, 2.2)).not.toContain("balk");
  });

  it("들키지 않고 아슬아슬을 잇는다 → 더 빠르고 길어지다가, 들키면 처음으로", () => {
    const round = startRound(FLOOR);
    const rates: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      round.time = 2.2;
      round.s = 6;
      round.isHidden = true;
      round.hiddenFor = 0;
      run(round, false, 0.2);
      rates.push(round.boostRate);
    }
    expect(round.chain).toBe(6);
    expect(rates[1]).toBeGreaterThan(rates[0]);
    expect(rates[5]).toBe(BOOST_TOP);
    round.time = 2.4;
    round.isHidden = false;
    expect(run(round, true, 0.3)).toContain("caught");
    expect(round.chain).toBe(0);
  });

  it("앞 층의 아슬아슬 → 다음 층으로 이어진다", () => {
    expect(startRound(FLOOR, 3).chain).toBe(3);
  });

  it("눈이 하나도 없이 가장 빠르게만 걸어도 → 다섯 층을 걷는 데 20초가 넘고, 그냥 걸으면 38초가 넘는다", () => {
    const length = FLOORS.reduce((sum, floor) => sum + floor.length, 0);
    expect(length / (WALK_SPEED * BOOST_TOP)).toBeGreaterThan(20);
    expect(length / WALK_SPEED).toBeGreaterThan(38);
  });
});

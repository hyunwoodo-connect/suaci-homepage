import { describe, expect, it } from "vitest";

import { SKIP_MONDAY_GOAL } from "../goal";
import { PLANNED_WEEKS, WEEKEND, centreOf, stepOf } from "./course";
import { airTime, holdFor, reachOf } from "./jump";
import type { Round, RoundEvent } from "./round";
import {
  LEAVE_COMBO,
  SINK_SECONDS,
  aimOf,
  cancel,
  goOn,
  press,
  release,
  startRound,
  stepRound,
} from "./round";

const DT = 1 / 120;

/** 지금부터 seconds 초를 보내고 일어난 일을 모은다 */
function pass(round: Round, seconds: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...stepRound(round, DT));
  return events;
}

/** 다시 설 수 있을 때까지(깼으면 그만) */
function settle(round: Round): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let i = 0; i < 1200 && round.mode !== "stand" && round.mode !== "done"; i += 1)
    events.push(...stepRound(round, DT));
  return events;
}

/** 앞의 칸(skip 이면 그다음 칸) 가운데에서 off m 비껴 닿게 뛰고 선다 */
function leap(round: Round, off = 0, skip = false): RoundEvent[] {
  const target = round.at + (skip ? 2 : 1);
  const step = stepOf(round.days[round.at + 1].way);
  press(round);
  const events: RoundEvent[] = [];
  for (let i = 0; i < 2000; i += 1) {
    events.push(...stepRound(round, DT));
    const hold = round.charge ?? 0;
    const reach = reachOf(hold);
    const centre = centreOf(round.days[target], round.time + airTime(reach));
    const away = (centre.x - round.pos.x) * step.x + (centre.z - round.pos.z) * step.z;
    // 당겨 주는 만큼 더 비껴 뛴다
    if (hold > 0.1 && reach >= away + off / 0.8) break;
  }
  events.push(...release(round));
  return [...events, ...settle(round)];
}

const types = (events: RoundEvent[]) => events.map((event) => event.type);

describe("한 판", () => {
  it("한가운데에 닿는다 → 다음 칸에 서고 이어진 수가 는다", () => {
    const round = startRound();
    const events = leap(round);
    expect(round.at).toBe(1);
    expect(events).toContainEqual({ type: "land", isMoved: true, combo: 1 });
  });

  it("칸의 가장자리 → 서지만 이어지지 않는다", () => {
    const round = startRound();
    leap(round);
    leap(round, 0.6);
    expect(round.at).toBe(2);
    expect(round.combo).toBe(0);
  });

  it("칸 밖 → 떨어져 떠나온 칸의 그 자리로. 모은 주말도 그대로다", () => {
    const round = startRound();
    while (round.weekends < 1) leap(round, 0.3);
    leap(round);
    leap(round);
    const stood = { ...round.pos };
    const events = leap(round, 1.3);
    expect(types(events)).toEqual(expect.arrayContaining(["fall", "back"]));
    expect(round.days[round.at]).toMatchObject({ week: 1, weekday: 1 });
    expect(round.pos).toEqual(stood);
    expect(round.weekends).toBe(1);
  });

  it("주말 섬에서 떨어진다 → 섬의 뛰어오른 자리로", () => {
    const round = startRound();
    while (round.weekends < 1) leap(round, 0.3);
    const stood = { ...round.pos };
    const events = leap(round, 1);
    expect(types(events)).toContain("fall");
    expect(round.days[round.at]).toMatchObject({ week: 0, weekday: WEEKEND });
    expect(round.pos).toEqual(stood);
  });

  it("판의 첫 뜀은 한참 넘치게 눌러도 다음 칸에 닿는다", () => {
    const round = startRound();
    press(round);
    pass(round, 1.5);
    release(round);
    settle(round);
    expect(round.at).toBe(1);
  });

  it("판의 첫 뜀은 모자라게 눌러도 다음 칸에 닿는다. 둘째 뜀부터는 봐주지 않는다", () => {
    const round = startRound();
    press(round);
    pass(round, 0.2);
    release(round);
    settle(round);
    expect(round.at).toBe(1);
    expect(aimOf(round, 0.35).landsOn).toBeNull();
  });

  it("떨어지는 몸은 칸과 겹치지 않는다", () => {
    const round = startRound();
    leap(round);
    press(round);
    const next = round.days[2];
    pass(round, holdFor(2.6 + next.half + 0.3));
    release(round);
    const to = round.jump?.to ?? { x: 0, z: 0 };
    expect(round.jump?.landsOn).toBeNull();
    const away = Math.max(Math.abs(to.x - next.x), Math.abs(to.z - next.z));
    expect(away).toBeGreaterThan(next.half + 0.3);
  });

  it("톡 친다 → 제자리에서 폴짝", () => {
    const round = startRound();
    press(round);
    pass(round, 0.05);
    release(round);
    settle(round);
    expect(round.at).toBe(0);
    expect(round.pos).toEqual({ x: 0, z: 0 });
  });

  it("공중에서 미리 누르고 있다 → 닿는 순간부터 모은다", () => {
    const round = startRound();
    press(round);
    pass(round, holdFor(2.3));
    release(round);
    press(round);
    settle(round);
    pass(round, 0.2);
    expect(round.at).toBe(1);
    expect(round.charge).toBeGreaterThan(0.1);
  });

  it("손짓을 빼앗긴다 → 뛰지 않는다", () => {
    const round = startRound();
    press(round);
    pass(round, 0.5);
    cancel(round);
    expect(release(round)).toEqual([]);
    expect(round.mode).toBe("stand");
  });

  it("첫 주의 월요일은 오래 서 있어도 가라앉지 않는다", () => {
    const round = startRound();
    const events = pass(round, SINK_SECONDS * 3);
    expect(events).toEqual([]);
    expect(round.sunk).toBe(0);
  });

  it("둘째 주부터 월요일에 오래 서 있는다 → 가라앉아 떨어지고 다시 그 월요일", () => {
    const round = startRound();
    while (round.weekends < 1) leap(round, 0.3);
    leap(round, 0.2);
    const stood = { ...round.pos };
    const events = pass(round, SINK_SECONDS + 2);
    expect(events).toContainEqual({ type: "fall", weekday: 0 });
    expect(round.days[round.at]).toMatchObject({ week: 1, weekday: 0 });
    expect(round.pos).toEqual(stood);
    expect(round.sunk).toBeLessThan(0.3);
  });

  it("주말에서 멀리 뛴다 → 월요일을 건너뛰어 화요일에 선다", () => {
    const round = startRound();
    while (round.weekends < 1) leap(round, 0.3);
    const events = leap(round, 0, true);
    expect(types(events)).toContain("skipMonday");
    expect(round.days[round.at]).toMatchObject({ week: 1, weekday: 1 });
  });

  it("한가운데 셋을 잇는다 → 연차로 한 칸 더 간다", () => {
    const round = startRound();
    for (let i = 1; i < LEAVE_COMBO; i += 1) leap(round);
    const events = leap(round);
    expect(types(events)).toContain("leave");
    expect(round.at).toBe(LEAVE_COMBO + 1);
    expect(round.combo).toBe(0);
  });

  it("주말 넷 → 깬다. 이어 놀면 다음 월요일로 갈 수 있다", () => {
    const round = startRound();
    const events: RoundEvent[] = [];
    while (round.mode !== "done") events.push(...leap(round, 0.3));
    expect(types(events).filter((type) => type === "clear")).toHaveLength(1);
    expect(round.weekends).toBe(SKIP_MONDAY_GOAL.count);
    expect(PLANNED_WEEKS).toBe(SKIP_MONDAY_GOAL.count);
    goOn(round);
    leap(round);
    expect(round.days[round.at]).toMatchObject({ week: 4, weekday: 0 });
  });
});

describe("30초 하한", () => {
  // 손이 완벽한 사람(생각하는 시간 0)이 시간을 아끼는 꾀를 모두 쓴다: 칸의 앞 끝에 닿기, 월요일 건너뛰기, 연차 쓰기
  const tricks = [
    { name: "늘 한가운데", offs: [0, 0, 0] },
    { name: "늘 앞 끝", offs: [-1, -1, -1] },
    { name: "가운데의 앞 끝", offs: [-0.14, -0.14, -0.14] },
  ];
  for (const { name, offs } of tricks)
    it(`${name} → 그래도 31초가 넘는다`, () => {
      for (let seed = 0; seed < 12; seed += 1) {
        const round = startRound(undefined, seed);
        for (let i = 0; round.mode !== "done"; i += 1) {
          const onWeekend = round.days[round.at].weekday === WEEKEND;
          const next = round.days[round.at + (onWeekend ? 2 : 1)];
          const isWeekendNext = next.weekday === WEEKEND;
          // 당겨 주는 몫까지 다 쓴 앞 끝(야근 칸은 가장 작을 때로 친다)
          const half = next.half * (next.kind === "overtime" ? 0.76 : 1);
          const edge = -0.8 * (half + 0.15);
          const off = isWeekendNext || offs[i % 3] === -1 ? edge : offs[i % 3];
          leap(round, off, onWeekend);
          expect(i).toBeLessThan(60);
        }
        expect(round.time).toBeGreaterThan(31);
      }
    });

  it("실수 없는 손이 칸마다 0.3초만 고른다 → 그래도 45초가 넘는다", () => {
    const round = startRound();
    while (round.mode !== "done") {
      pass(round, 0.3);
      leap(round, 0.1);
    }
    expect(round.time).toBeGreaterThan(45);
    expect(round.time).toBeLessThan(60);
  });

  it("마구 두드린다 → 1분이 지나도 못 깬다", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const round = startRound();
    while (round.time < 60) {
      press(round);
      pass(round, 0.02 + rand() * 0.4);
      release(round);
      pass(round, rand() * 0.1);
    }
    expect(round.mode).not.toBe("done");
  });
});

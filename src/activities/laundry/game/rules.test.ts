import { describe, expect, it } from "vitest";

import { LAUNDRY_GOAL } from "../goal";
import { recapNote, restLine } from "./recap";
import type { Round, RoundEvent } from "./rules";
import {
  begin,
  bumpsOf,
  DARK,
  DOOR,
  FALL,
  HALL,
  lightAt,
  newRound,
  REFOLD,
  RUG,
  slowest,
  stepRound,
  STOW,
  STROLL,
  strollX,
  TIPTOE,
  TRIPS,
} from "./rules";

const STEP = 1 / 60;

/** 손 하나로 seconds 초를 논다. hand: 판을 보고 밀 세기를 고른다 */
function play(hand: (round: Round, time: number) => number, seconds: number) {
  const round = newRound(),
    events: RoundEvent[] = [];
  begin(round);
  for (let time = 0; time < seconds && round.phase !== "done"; time += STEP) {
    const push = hand(round, time);
    events.push(...stepRound(round, STEP, push));
  }
  return { round, events };
}

/** 기운 반대로 미는 손. late: 늦게 보는 정도(초), 그만큼 지난 탑을 보고 민다 */
function steadyHand(late: number, gain: number, shake = 0) {
  const seen: { lean: number; spin: number }[] = [];
  const lag = Math.round(late / STEP);
  let seed = 7;
  return (round: Round) => {
    seen.push({ lean: round.lean, spin: round.spin });
    const past = seen[Math.max(0, seen.length - 1 - lag)];
    seed = (seed * 16807) % 2147483647;
    const jitter = (seed / 2147483647 - 0.5) * shake;
    return -past.lean * gain + jitter;
  };
}

/** 살살 가는 손이 고르는 빠르기(0..1): 가장 신이 났을 때(걸음 1.95m/s)도 살살 걸음 안쪽이다 */
const SOFT = (TIPTOE - 0.04) / 1.95;

/** 걷는 빠르기를 고르는 법: 늘 빨리 · 늘 살살 · 방해물 앞에서만 살살 */
type Pace = "fast" | "slow" | "look";

/** 사람 손처럼(0.12초 늦게 보고 조금 떨며) 여러 판을 놀아 깬 시간의 평균(초)을 낸다. 판마다 좌우와 방해물 자리가 다르다 */
function averageTime(pace: Pace, rounds: number, ahead = 0.5, soft = SOFT): number {
  let seed = 11,
    total = 0;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const lag = Math.round(0.12 / STEP);
  for (let n = 0; n < rounds; n += 1) {
    const mirror = random() < 0.5 ? -1 : 1,
      shift = random() * 0.9 - 0.45,
      round = newRound(mirror, shift),
      seen: { lean: number; spin: number }[] = [];
    begin(round);
    while (round.phase !== "done" && round.time < 600) {
      seen.push({ lean: round.lean, spin: round.spin });
      const past = seen[Math.max(0, seen.length - 1 - lag)],
        steer = -(past.lean * 3 + past.spin * 0.6),
        push = Math.max(-1, Math.min(1, steer)) + (random() - 0.5) * 0.1;
      const next = bumpsOf(round)[round.passed],
        isNear = next !== undefined && next.at - round.dist < ahead,
        isSoft = pace === "slow" || (pace === "look" && isNear);
      stepRound(round, STEP, push, isSoft ? soft : 1);
    }
    total += round.time;
  }
  return total / rounds;
}

describe("빨래 끝", () => {
  it("첫 손길 전 → 시계도 탑도 멈춰 있다", () => {
    const round = newRound();
    stepRound(round, 1, 0);
    expect(round.time).toBe(0);
    expect(round.dist).toBe(0);
  });

  it("가만히 둔다 → 첫 탑은 엎지도 걷지도 않고 기다린다", () => {
    const { round, events } = play(() => 0, 600);
    expect(round.trip).toBe(0);
    expect(round.dist).toBe(0);
    expect(events).toEqual([]);
  });

  it("첫 탑은 무슨 짓을 해도 엎지 않는다", () => {
    for (const push of [-1, 0.3, 1]) {
      const round = newRound();
      begin(round);
      const events: RoundEvent[] = [];
      for (let time = 0; time < 20 && round.trip === 0; time += STEP)
        events.push(...stepRound(round, STEP, push));
      expect(events.some((e) => e.type === "spill")).toBe(false);
    }
  });

  it("한 번 밀고 손을 뗀다(서 있는다) → 한 걸음도 못 간다", () => {
    const round = newRound();
    begin(round);
    stepRound(round, STEP, 0.3, 0.6);
    for (let time = 0; time < 300; time += STEP) stepRound(round, STEP, 0, 0);
    expect(round.trip).toBe(0);
    expect(round.dist).toBeLessThan(0.1);
  });

  it("살살 지나간다 → 걸리지 않는다, 흔들리는 채로 달리면 걸려서 멈칫한다", () => {
    for (const [drive, kind] of [
      [0.3, "dodge"],
      [1, "bump"],
    ] as const) {
      const round = newRound();
      begin(round);
      round.hasPushed = true;
      round.trip = 1;
      round.lean = 0.3;
      const [bump] = bumpsOf(round);
      round.dist = bump.at - 0.05;
      const events: RoundEvent[] = [];
      for (let time = 0; time < 1 && events.length === 0; time += STEP)
        events.push(...stepRound(round, STEP, 0, drive).filter((e) => e.type !== "rug"));
      expect(events[0]?.type).toBe(kind);
    }
  });

  it("탑이 곧으면 달려도 걸리지 않는다", () => {
    const round = newRound();
    begin(round);
    round.hasPushed = true;
    round.trip = 1;
    round.lean = 0;
    const [bump] = bumpsOf(round);
    round.dist = bump.at - 0.03;
    round.since = 5;
    const events: RoundEvent[] = [];
    for (let step = 0; step < 6 && events.length === 0; step += 1)
      events.push(...stepRound(round, STEP, 0, 1).filter((e) => e.type !== "rug"));
    expect(events[0]).toMatchObject({ type: "dodge", isQuick: true });
    expect(round.stall).toBe(0);
  });

  it("판마다 좌우가 뒤집혀도 방해물의 수와 종류는 같다", () => {
    const plain = bumpsOf({ trip: 4, mirror: 1, shift: 0 }),
      turned = bumpsOf({ trip: 4, mirror: -1, shift: 0.3 });
    expect(turned.map((b) => b.kind)).toEqual(plain.map((b) => b.kind));
    expect(turned.map((b) => b.side)).toEqual(plain.map((b) => -b.side));
  });

  it("한쪽으로만 민다 → 깨지 못한다", () => {
    for (const side of [-1, 1]) {
      const { round } = play(() => side, 300);
      expect(round.phase).not.toBe("done");
      // 첫 탑은 엎지 않으니 지나가지만, 둘째 탑부터는 못 넘는다
      expect(round.trip).toBeLessThanOrEqual(1);
    }
  });

  it("마구 흔든다 → 5분 안에 깨지 못한다", () => {
    for (const beat of [0.08, 0.15, 0.3, 0.5]) {
      const { round } = play((_, time) => (Math.floor(time / beat) % 2 === 0 ? 1 : -1), 600);
      expect(round.phase).not.toBe("done");
    }
  });

  it("잘하는 손 → 엎지 않고 50초 안에 깬다", () => {
    const hand = steadyHand(0.1, 4);
    const { round, events } = play(hand, 120);
    expect(round.phase).toBe("done");
    expect(round.spills).toBe(0);
    expect(round.time).toBeLessThan(50);
    expect(events.filter((e) => e.type === "arrive")).toHaveLength(TRIPS);
  });

  it("서툰 손(0.4초 늦게 본다) → 엎어 가면서도 2분 안에 깬다", () => {
    const hand = steadyHand(0.4, 1.3, 0.6);
    const { round } = play(hand, 240);
    if (process.env.LAUNDRY_SIM) {
      const good = play(steadyHand(0.1, 4), 240).round;
      console.info("laundry-sim hands", good.time.toFixed(1), round.time.toFixed(1), round.spills);
    }
    expect(round.phase).toBe("done");
    expect(round.time).toBeLessThan(120);
  });

  it("잘하는 손이 서툰 손보다 빠르다", () => {
    const good = play(steadyHand(0.1, 4), 240).round.time,
      fair = play(steadyHand(0.25, 1.8, 0.4), 240).round.time,
      poor = play(steadyHand(0.4, 1.3, 0.6), 240).round.time;
    expect(good).toBeLessThan(fair - 3);
    expect(fair).toBeLessThan(poor - 3);
  });

  it("엎는다 → 러그를 지났으면 러그에서, 아니면 처음에서 다시 든다", () => {
    const round = newRound();
    begin(round);
    round.hasPushed = true;
    round.trip = 1;
    round.dist = RUG + 2;
    round.hasRug = true;
    round.lean = FALL;
    const events = stepRound(round, STEP, 0);
    expect(events).toEqual([{ type: "spill" }]);
    for (let time = 0; time < 3; time += STEP) stepRound(round, STEP, 0);
    expect(round.dist).toBeGreaterThanOrEqual(RUG);
    expect(round.dist).toBeLessThan(RUG + 2);
  });

  it("넘어가는 탑에 끌려 러그를 지난다 → 러그를 얻지 못해 처음에서 다시 든다", () => {
    const round = newRound();
    begin(round);
    round.dist = RUG - 0.2;
    round.lean = FALL - 0.1;
    for (let time = 0; time < 4; time += STEP) stepRound(round, STEP, 0);
    expect(round.hasRug).toBe(false);
    expect(round.dist).toBeLessThan(RUG);
  });

  it("옷장에 닿는다 → 넣고 다음 탑을 처음부터 든다", () => {
    const round = newRound();
    begin(round);
    round.hasPushed = true;
    round.dist = HALL - 0.01;
    round.lean = 0;
    const events: RoundEvent[] = [];
    for (let time = 0; time < 2; time += STEP) events.push(...stepRound(round, STEP, 0));
    const kinds = events.map((e) => e.type).filter((type) => type !== "rug");
    expect(kinds).toEqual(["arrive", "next"]);
    expect(round.trip).toBe(1);
    expect(round.dist).toBeLessThan(1.5);
  });

  it("400판: 방해물 앞에서 살살 가는 손이 늘 빨리 가는 손보다 빠르고, 늘 살살 가는 손이 가장 느리다", () => {
    const look = averageTime("look", 400),
      fast = averageTime("fast", 400),
      slow = averageTime("slow", 400);
    if (process.env.LAUNDRY_SIM) {
      const tight = averageTime("look", 400, 0.3),
        wide = averageTime("look", 400, 0.8);
      console.info("laundry-sim", JSON.stringify({ look, fast, slow, tight, wide }));
    }
    expect(look).toBeLessThan(fast - 1.5);
    expect(fast).toBeLessThan(slow);
  });

  it("3번째 탑: 오가는 고양이가 길을 막고 있을 때 달리면 걸리고, 비켜 있으면 달려도 지나간다", () => {
    for (const [time, kind] of [
      [0, "bump"],
      [Math.PI / 2 / STROLL.rate, "dodge"],
    ] as const) {
      const round = newRound();
      begin(round);
      round.hasPushed = true;
      round.trip = 2;
      round.since = 5;
      round.zest = 1;
      round.lean = 0.2;
      round.time = time;
      const [cat] = bumpsOf(round);
      expect(cat.kind).toBe("stroll");
      round.dist = cat.at - 0.01;
      const events = stepRound(round, STEP, 0, 1).filter((e) => e.type !== "rug");
      expect(events[0]?.type).toBe(kind);
    }
    const blocked = Math.abs(strollX({ time: 0, mirror: 1 })),
      clear = Math.abs(strollX({ time: Math.PI / 2 / STROLL.rate, mirror: -1 }));
    expect(blocked).toBeLessThan(STROLL.block);
    expect(clear).toBeGreaterThan(STROLL.block);
  });

  it("4번째 탑: 복도 가운데에서만 불이 나가고, 들어설 때 깜빡인다", () => {
    const mid = (DARK.from + DARK.to) / 2;
    expect(lightAt({ trip: 3, dist: DARK.from - 0.1 })).toBe(1);
    expect(lightAt({ trip: 3, dist: mid })).toBe(0);
    expect(lightAt({ trip: 3, dist: DARK.to + 0.1 })).toBe(1);
    expect(lightAt({ trip: 2, dist: mid })).toBe(1);
    const blinks = new Set<number>();
    for (let dist = DARK.from; dist < DARK.from + DARK.flicker; dist += 0.02)
      blinks.add(lightAt({ trip: 3, dist }));
    expect(blinks.size).toBe(2);
  });

  it("5번째 탑: 문이 닫히기 전에 닿으면 바로 넣고, 늦으면 문이 다시 열리기를 기다린다", () => {
    const stowed = (drive: number) => {
      const round = newRound();
      begin(round);
      round.hasPushed = true;
      round.trip = TRIPS - 1;
      round.dist = DOOR.from - 0.01;
      round.passed = 9;
      const events: RoundEvent[] = [];
      while (round.phase === "walk" && round.time < 60) {
        const push = -round.lean * 4;
        events.push(...stepRound(round, STEP, push, drive));
      }
      const arrived = round.time;
      while (round.phase === "stow") stepRound(round, STEP, 0, 0);
      return { events, isLate: round.isLate, took: round.time - arrived };
    };
    const quick = stowed(1),
      slow = stowed(0.4);
    expect(quick.events.some((e) => e.type === "door")).toBe(true);
    expect(quick.isLate).toBe(false);
    expect(slow.isLate).toBe(true);
    expect(quick.took).toBeCloseTo(STOW, 1);
    expect(slow.took).toBeCloseTo(STOW + DOOR.reopen, 1);
  });

  it("5번째 탑: 서 있어도 문은 닫히고, 엎으면 다시 열린다", () => {
    const round = newRound();
    begin(round);
    round.hasPushed = true;
    round.trip = TRIPS - 1;
    round.dist = DOOR.from + 1;
    round.passed = 9;
    for (let time = 0; time < 2; time += STEP) stepRound(round, STEP, -round.lean * 4, 0);
    expect(round.door).toBeLessThan(0.8);
    round.lean = FALL;
    for (let time = 0; time < REFOLD + 0.2; time += STEP) stepRound(round, STEP, 0, 0);
    expect(round.phase).toBe("walk");
    expect(round.door).toBe(1);
  });

  it("같은 탑을 두 번째 엎는다 → 가눈 채 가 본 곳에서 조금 물러나 다시 든다(처음 엎으면 처음부터)", () => {
    const round = newRound();
    begin(round);
    round.hasPushed = true;
    round.trip = 1;
    round.passed = 9;
    const spillAfter = (seconds: number) => {
      for (let time = 0; time < seconds; time += STEP) stepRound(round, STEP, -round.lean * 4, 0.5);
      round.lean = FALL;
      for (let time = 0; time < REFOLD + 0.1; time += STEP) stepRound(round, STEP, 0, 0);
    };
    spillAfter(5);
    expect(round.dist).toBe(0);
    const reached = round.held;
    expect(reached).toBeGreaterThan(1.6);
    spillAfter(1);
    expect(round.dist).toBeCloseTo(reached - 1.5, 1);
  });

  it("가만히 대고만 있는다(밀지 않고 걷기만) → 엎기만 해서는 한 탑도 못 넘긴다", () => {
    for (const drive of [0.6, 1]) {
      const round = newRound();
      begin(round);
      round.hasPushed = true;
      round.trip = 1;
      for (let time = 0; time < 300; time += STEP) stepRound(round, STEP, 0, drive);
      expect(round.trip).toBe(1);
      expect(round.held).toBe(0);
    }
  });

  it("탑마다 여섯 번쯤 엎는 손도 2분 안에 깬다", () => {
    // 서툰 손이 5초마다 한 번씩 탑을 놓쳐 버린다(여섯 번) — 걸음은 손가락을 대고만 있는 빠르기
    const round = newRound();
    begin(round);
    const hand = steadyHand(0.4, 1.3, 0.6);
    let forced = 0,
      next = 5;
    while (round.phase !== "done" && round.time < 300) {
      const isDue = round.phase === "walk" && round.trip > 0 && round.time > next && forced < 6;
      if (isDue) {
        round.lean = FALL;
        forced += 1;
        next = round.time + 5;
      }
      stepRound(round, STEP, hand(round), 0.6);
    }
    if (process.env.LAUNDRY_SIM)
      console.info(
        "laundry-sim six",
        round.time.toFixed(1),
        round.spills,
        JSON.stringify(round.laps),
      );
    expect(round.spills).toBeGreaterThanOrEqual(6);
    expect(round.time).toBeLessThan(120);
  });

  it("시작 화면의 목표 수는 날라야 하는 탑의 수다", () => {
    expect(LAUNDRY_GOAL.count).toBe(TRIPS);
  });

  it("깬 뒤의 말: 안 엎었으면 자랑, 엎었으면 가장 오래 걸린 탑을 탓한다", () => {
    expect(restLine({ spills: 0, laps: [6, 7, 12, 9, 11] })).toContain("반듯한");
    expect(restLine({ spills: 2, laps: [6, 7, 12, 9, 11] })).toContain("고양이");
    expect(restLine({ spills: 1, laps: [6, 7, 8, 9, 15] })).toContain("문");
    expect(recapNote({ spills: 2, laps: [6, 7, 8, 18.24, 11] })).toBe(
      "엎은 것 2번 · 제일 오래 든 4번째 탑 18.2초",
    );
    expect(recapNote({ spills: 0, laps: [6, 7, 8, 9, 11] })).toContain("한 번도 안 엎었다");
  });

  it("돌아보기: 가장 오래 걸린 탑을 고른다", () => {
    expect(slowest({ laps: [] })).toBeNull();
    expect(slowest({ laps: [6, 7, 12.5, 9, 11] })).toEqual({ trip: 2, seconds: 12.5 });
    const { round } = play(steadyHand(0.1, 4), 120);
    expect(round.laps).toHaveLength(TRIPS);
    const total = round.laps.reduce((sum, lap) => sum + lap, 0);
    expect(total).toBeCloseTo(round.time, 5);
  });
});

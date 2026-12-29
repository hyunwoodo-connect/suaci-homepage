import { describe, expect, it } from "vitest";

import { LAUNDRY_GOAL } from "../goal";
import { recapNote, restLine } from "./recap";
import type { Mix, Round, RoundEvent } from "./rules";
import {
  begin,
  bumpsOf,
  DARK,
  DOOR,
  FALL,
  HALL,
  helpOf,
  lightAt,
  mixUp,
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
function play(hand: (round: Round, time: number) => number, seconds: number, drive = 1, mix?: Mix) {
  const round = newRound(1, 0, mix),
    events: RoundEvent[] = [];
  begin(round);
  for (let time = 0; time < seconds && round.phase !== "done"; time += STEP) {
    const push = hand(round, time);
    events.push(...stepRound(round, STEP, push, drive));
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

  it("대고만 있는다 → 첫 탑은 걸어가 넣는다(안내대로), 2번째 탑은 10분을 대고 있어도 못 넘긴다", () => {
    for (const drive of [0.6, 1]) {
      const { round, events } = play(() => 0, 600, drive);
      expect(round.laps).toHaveLength(1);
      expect(round.laps[0]).toBeLessThan(40);
      expect(round.trip).toBe(1);
      expect(round.held).toBe(0);
      expect(events.some((e) => e.type === "rug")).toBe(false);
    }
  });

  it("손을 대지 않는다(걷지 않는다) → 첫 탑도 제자리다", () => {
    const { round } = play(() => 0, 60, 0);
    expect(round.trip).toBe(0);
    expect(round.dist).toBe(0);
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

  it("마구 흔든다(대고 있는 걸음으로도) → 돕기가 다 붙어도 깨지 못한다", () => {
    for (const beat of [0.08, 0.15, 0.3, 0.5, 0.8]) {
      const { round } = play((_, time) => (Math.floor(time / beat) % 2 === 0 ? 1 : -1), 600, 0.6);
      expect(round.phase).not.toBe("done");
      expect(round.trip).toBeLessThanOrEqual(1);
    }
  });

  it("더 서툰 손(0.6초 늦게 보고 세게 민다) → 엎을수록 탑이 묵직해져 2분 30초 안에 깬다", () => {
    const times: number[] = [];
    for (const gain of [1.3, 2, 3.5]) {
      const hand = steadyHand(0.6, gain, 0.3);
      const { round } = play(hand, 300, 0.6);
      if (process.env.LAUNDRY_SIM)
        console.info(
          "laundry-sim slow",
          gain,
          round.time.toFixed(1),
          round.spills,
          round.trip,
          round.laps.map((lap) => Math.round(lap)).join(","),
        );
      times.push(round.phase === "done" ? round.time : 999);
    }
    for (const time of times) expect(time).toBeLessThan(150);
  });

  it("돕기: 같은 탑을 세 번째 엎은 때부터 붙고, 붙은 뒤로는 다음 탑에서도 엎을 때마다 는다. 안 엎는 손에는 없다", () => {
    expect(helpOf({ aid: 0, tripSpills: 2 })).toBe(0);
    expect(helpOf({ aid: 0, tripSpills: 3 })).toBe(1);
    expect(helpOf({ aid: 1, tripSpills: 0 })).toBe(1);
    expect(helpOf({ aid: 1, tripSpills: 1 })).toBe(2);
    expect(helpOf({ aid: 0, tripSpills: 40 })).toBe(3);
    const good = play(steadyHand(0.1, 4), 120).round,
      fair = play(steadyHand(0.25, 1.8, 0.4), 240).round;
    expect(good.aid).toBe(0);
    expect(fair.aid).toBe(0);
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
    expect(events).toEqual([{ type: "spill", cause: null }]);
    for (let time = 0; time < 3; time += STEP) stepRound(round, STEP, 0);
    expect(round.dist).toBeGreaterThanOrEqual(RUG);
    expect(round.dist).toBeLessThan(RUG + 2);
  });

  it("넘어가는 탑에 끌려 러그를 지난다 → 러그를 얻지 못해 처음에서 다시 든다", () => {
    const round = newRound();
    begin(round);
    round.trip = 1;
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

  it("방해물 섞기: 탑마다의 수와 자리는 그대로, 종류와 불 나가는 탑만 판마다 다르다", () => {
    const plain = newRound();
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      let state = seed * 7919;
      const random = () => {
        state = (state * 48271) % 2147483647;
        return state / 2147483647;
      };
      const mix = mixUp(random);
      expect([2, 3]).toContain(mix.dark);
      mix.bumps.forEach((slots, trip) => {
        const kinds = slots.map((slot) => slot.kind),
          strolls = kinds.filter((kind) => kind === "stroll").length,
          toys = kinds.filter((kind) => kind === "toy").length,
          cats = kinds.filter((kind) => kind === "cat").length;
        expect(slots.map((slot) => slot.at)).toEqual(plain.bumps[trip].map((slot) => slot.at));
        expect(toys).toBeLessThanOrEqual(2);
        expect(cats).toBeLessThanOrEqual(2);
        expect(strolls).toBeLessThanOrEqual(1);
        if (trip === mix.dark || trip === 4) expect(strolls).toBe(0);
      });
      const round = newRound(1, 0, mix),
        mid = (DARK.from + DARK.to) / 2;
      expect(lightAt({ ...round, trip: mix.dark, dist: mid })).toBe(0);
      expect(lightAt({ ...round, trip: 5 - mix.dark, dist: mid })).toBe(1);
      const label = mix.bumps.map((slots) => slots.map((slot) => slot.kind[0]).join("")).join("/");
      seen.add(`${mix.dark}:${label}`);
    }
    expect(seen.size).toBeGreaterThan(8);
  });

  it("섞인 판에서도 잘하는 손은 50초 안에, 서툰 손은 2분 안에 깬다", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      let state = seed * 104729;
      const random = () => {
        state = (state * 48271) % 2147483647;
        return state / 2147483647;
      };
      const mix = mixUp(random);
      const goodHand = steadyHand(0.1, 4),
        poorHand = steadyHand(0.4, 1.3, 0.6);
      const good = play(goodHand, 240, 1, mix).round,
        poor = play(poorHand, 240, 1, mix).round;
      expect(good.phase).toBe("done");
      expect(good.time).toBeLessThan(50);
      expect(poor.phase).toBe("done");
      expect(poor.time).toBeLessThan(120);
    }
  });

  it("움직임 줄이기: 불이 깜빡이지 않고 한 번에 나갔다가 한 번에 들어온다", () => {
    let flips = 0,
      before = 1;
    for (let dist = DARK.from - 0.5; dist < DARK.to + 0.5; dist += 0.02) {
      const now = lightAt({ trip: DARK.trip, dist }, true);
      if (now !== before) flips += 1;
      before = now;
    }
    expect(flips).toBe(2);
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
    const none = { cat: false, toy: false, dark: false, late: false },
      clean = [none, none, none, none, none];
    expect(restLine({ spills: 0, laps: [6, 7, 12, 9, 11], marks: clean })).toBe(
      "오늘 갠 것 중\n제일 반듯한 건 나",
    );
    // 탓은 그 탑에서 실제로 있었던 일만: 문이 안 닫혔으면 문을, 고양이에 안 걸렸으면 고양이를 탓하지 않는다
    expect(restLine({ spills: 3, laps: [6, 7, 8, 9, 15], marks: clean })).toBe(
      "세 번 엎고도\n다 넣었다",
    );
    expect(restLine({ spills: 2, laps: [6, 7, 12, 9, 11], marks: clean })).not.toContain("고양이");
    expect(restLine({ spills: 14, laps: [6, 7, 12, 9, 11], marks: [] })).toContain("14번 엎고도");
    const late = [none, none, none, none, { ...none, late: true }],
      cat = [none, none, { ...none, cat: true }, none, none],
      dark = [none, none, none, { ...none, dark: true, toy: true }, none];
    expect(restLine({ spills: 1, laps: [6, 7, 8, 9, 15], marks: late })).toContain("문만");
    expect(restLine({ spills: 2, laps: [6, 7, 12, 9, 11], marks: cat })).toContain("고양이만");
    expect(restLine({ spills: 2, laps: [6, 7, 8, 19, 11], marks: dark })).toContain("불만");
    // 고양이에 걸린 것은 3번째 탑인데 가장 오래 걸린 것이 5번째 탑이면 고양이를 탓하지 않는다
    expect(restLine({ spills: 2, laps: [6, 7, 12, 9, 15], marks: cat })).toContain("두 번 엎고도");
    for (const marks of [clean, late, cat, dark])
      for (const line of restLine({ spills: 2, laps: [6, 7, 8, 19, 21], marks }).split("\n"))
        expect(line.length).toBeLessThanOrEqual(11);
    expect(recapNote({ spills: 2, laps: [6, 7, 8, 18.24, 11] })).toBe(
      "엎은 것 2번 · 제일 오래 든 4번째 탑 18.2초",
    );
    expect(recapNote({ spills: 0, laps: [6, 7, 8, 9, 11] })).toContain("한 번도 안 엎었다");
  });

  it("일지: 걸린 것·늦은 문은 그 탑에 적히고, 걸린 직후에 엎으면 엎은 까닭이 그것이다", () => {
    const round = newRound();
    begin(round);
    round.trip = 2;
    round.dist = bumpsOf(round)[1].at - 0.05;
    round.passed = 1;
    round.lean = 0.3;
    const events = stepRound(round, 0.1, 0, 1);
    expect(events.some((e) => e.type === "bump" && e.kind === "toy")).toBe(true);
    expect(round.marks[2]).toEqual({ cat: false, toy: true, dark: false, late: false });
    round.lean = FALL;
    const spilt = stepRound(round, STEP, 0, 1).find((e) => e.type === "spill");
    expect(spilt).toEqual({ type: "spill", cause: "toy" });
    // 걸린 적 없이 엎으면 까닭이 없다. 불이 나간 데서 엎으면 어두워서다
    const plain = newRound();
    begin(plain);
    plain.trip = 1;
    plain.lean = FALL;
    expect(stepRound(plain, STEP, 0, 1)).toEqual([{ type: "spill", cause: null }]);
    const dim = newRound();
    begin(dim);
    dim.trip = DARK.trip;
    dim.dist = 5;
    dim.passed = 1;
    dim.lean = FALL;
    expect(stepRound(dim, STEP, 0, 1)).toEqual([{ type: "spill", cause: "dark" }]);
    expect(dim.marks[DARK.trip].dark).toBe(true);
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

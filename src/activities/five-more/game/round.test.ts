import { describe, expect, it } from "vitest";

import type { Rng } from "@/lib/game-kit/random";

import type { Round, RoundEvent } from "./round";
import {
  FLOP_SECONDS,
  beginRound,
  loudness,
  pressEmpty,
  pressThing,
  startRound,
  stepRound,
} from "./round";
import { SPOTS } from "./spots";

const DT = 1 / 60;

// 늘 같은 차례로 나오는 무작위
function dice(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function begin(goal: number | null = 30): Round {
  const round = startRound(goal);
  beginRound(round);
  return round;
}

/** 울린 지 delay 초가 지난 알람을 누르는 손. missEvery 번에 한 번 빈 곳을 누른다 */
function playUntilClear(
  seed: number,
  delay: number,
  missEvery = Infinity,
  catEvery = Infinity,
  rest = 0.22,
) {
  const rand = dice(seed),
    round = begin();
  let seconds = 0,
    taps = 0,
    flops = 0,
    cats = 0,
    freeAt = 0;
  const seen = new Map<string, number>();
  while (round.mode !== "clear" && seconds < 400) {
    const events: RoundEvent[] = stepRound(round, DT, rand);
    seconds += DT;
    for (const thing of round.things) {
      const key = `${thing.id}:${thing.taps}`;
      if (thing.state === "snooze") continue;
      if (!seen.has(key)) seen.set(key, seconds);
      const since = seconds - (seen.get(key) ?? seconds);
      if (since < delay || seconds < freeAt) continue;
      if (thing.kind === "cat") {
        cats += 1;
        if (cats % (catEvery * 60) !== 0) continue;
      }
      taps += 1;
      freeAt = seconds + rest;
      if (taps % missEvery === 0) events.push(...pressEmpty(round));
      else events.push(...pressThing(round, thing.id));
      break;
    }
    flops += events.filter((event) => event.type === "flop").length;
  }
  return { seconds, flops, round };
}

function mean(delay: number, missEvery = Infinity, catEvery = Infinity): number {
  let sum = 0;
  for (let seed = 1; seed <= 30; seed += 1)
    sum += playUntilClear(seed, delay, missEvery, catEvery).seconds;
  return sum / 30;
}

describe("round", () => {
  it("첫 손길 전 → 알람 하나가 울리며 기다리고 잠은 깎이지 않는다", () => {
    const round = startRound(30);
    for (let i = 0; i < 600; i += 1) stepRound(round, DT, dice(3));
    expect(round.mode).toBe("wait");
    expect(round.things).toHaveLength(1);
    expect(round.sleep).toBe(1);
  });

  it("탁상 알람을 누르면 → 꺼지고 하나를 센다", () => {
    const round = begin();
    const events = pressThing(round, round.things[0].id);
    expect(events).toMatchObject([{ type: "off", combo: 1 }]);
    expect(round.count).toBe(1);
    expect(loudness(round)).toBe(0);
  });

  it("휴대폰은 → 한 번 끄면 다시 울리고, 두 번째에 센다", () => {
    const round = begin();
    const [phone] = round.things;
    Object.assign(phone, { kind: "phone", taps: 2 });
    expect(pressThing(round, phone.id)).toMatchObject([{ type: "snooze" }]);
    expect(round.count).toBe(0);
    const types: string[] = [];
    for (let i = 0; i < 95; i += 1)
      types.push(...stepRound(round, DT, dice(5)).map((event) => event.type));
    expect(types).toContain("again");
    expect(pressThing(round, phone.id)).toMatchObject([{ type: "off" }]);
    expect(round.count).toBe(1);
  });

  it("한 번 끈 휴대폰을 또 누르면 → 벌 없이 아직이라고만 알린다", () => {
    const round = begin();
    const [phone] = round.things;
    Object.assign(phone, { kind: "phone", taps: 2 });
    round.combo = 4;
    pressThing(round, phone.id);
    const before = { sleep: round.sleep, combo: round.combo };
    expect(pressThing(round, phone.id)).toMatchObject([{ type: "wait" }]);
    expect(round).toMatchObject({ ...before, count: 0 });
  });

  it("도망가는 알람은 → 이불 위의 다른 자리로 뛴다", () => {
    const round = begin();
    const [runner] = round.things;
    Object.assign(runner, { kind: "runner" });
    const from = runner.spot;
    for (let i = 0; i < 90; i += 1) stepRound(round, DT, dice(5));
    expect(runner.spot).not.toBe(from);
    expect(SPOTS[runner.spot].kind).toBe("blanket");
  });

  it("고양이를 누르면 → 세지 않고 잠이 크게 깨고 콤보가 끊긴다", () => {
    const round = begin();
    round.combo = 5;
    Object.assign(round.things[0], { kind: "cat" });
    expect(pressThing(round, round.things[0].id)).toMatchObject([{ type: "cat" }]);
    expect(round).toMatchObject({ count: 0, combo: 0 });
    expect(round.sleep).toBeLessThan(0.75);
  });

  it("울리게 두면 → 잠이 바닥나 벌떡 일어나고, 알람 셋을 되돌린 뒤 이어 간다", () => {
    const round = begin();
    round.count = 10;
    const events: RoundEvent[] = [];
    for (let i = 0; i < 60 * 20 && round.mode === "play"; i += 1)
      events.push(...stepRound(round, DT, dice(9)));
    expect(events.at(-1)).toEqual({ type: "flop", lost: 3 });
    expect(round).toMatchObject({ mode: "flop", count: 7, things: [] });
    for (let i = 0; i < 60 * FLOP_SECONDS + 1; i += 1) stepRound(round, DT, dice(9));
    expect(round.mode).toBe("play");
  });

  it("서른 개를 다 끄면 → 깬다", () => {
    const { round } = playUntilClear(11, 0.4);
    expect(round).toMatchObject({ mode: "clear", count: 30, things: [] });
  });

  it("솟자마자 모두 맞히는 손이라도 → 30초 안에는 못 깬다", () => {
    for (let seed = 1; seed <= 40; seed += 1)
      expect(playUntilClear(seed, 0, Infinity, Infinity, 0).seconds).toBeGreaterThan(31);
  });

  it("솟을 자리를 미리 두드리고 있어도 → 30초 안에는 못 깬다", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rand = dice(seed),
        round = begin();
      let seconds = 0;
      while (round.mode !== "clear" && seconds < 200) {
        stepRound(round, DT, rand);
        seconds += DT;
        for (const thing of [...round.things])
          if (thing.kind !== "cat") pressThing(round, thing.id);
      }
      expect(seconds).toBeGreaterThan(31);
    }
  });

  it("1초 걸리고 가끔 헛짚는 손은 55~100초, 0.5초 손은 40~55초쯤에 깬다", () => {
    const casual = mean(1, 6, 1),
      skilled = mean(0.5, 25, 20);
    expect(casual).toBeGreaterThan(55);
    expect(casual).toBeLessThan(100);
    expect(skilled).toBeGreaterThan(40);
    expect(skilled).toBeLessThan(55);
  });

  it("손이 빠를수록 → 기록이 짧다(0.15초 손과 0.65초 손이 30% 넘게 벌어진다)", () => {
    const quick = mean(0.15),
      steady = mean(0.4),
      slow = mean(0.65);
    expect(steady).toBeGreaterThan(quick + 3);
    expect(slow / quick).toBeGreaterThan(1.3);
  });

  it("같은 손이면 → 판마다 기록이 거의 같다(운이 기록을 가르지 않는다)", () => {
    const times = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => playUntilClear(seed, 0.3).seconds);
    expect(Math.max(...times) - Math.min(...times)).toBeLessThan(1.5);
  });

  it("빨리 끄는 손은 → 빈 화면을 오래 보지 않는다(들썩임도 알람도 없는 때가 판의 절반이 안 된다)", () => {
    const rand = dice(4),
      round = begin();
    let steps = 0,
      empty = 0;
    for (; round.mode !== "clear" && steps < 60 * 200; steps += 1) {
      stepRound(round, DT, rand);
      const ringing = round.things.find((thing) => thing.kind !== "cat" && thing.time > 0.15);
      if (ringing && ringing.state !== "snooze") pressThing(round, ringing.id);
      const alarms = round.things.filter((thing) => thing.kind !== "cat");
      if (alarms.length + round.coming.length === 0) empty += 1;
    }
    expect(round.mode).toBe("clear");
    expect(empty / steps).toBeLessThan(0.4);
  });

  it("솟기 전에 → 그 자리를 미리 알리고, 알린 자리에서 솟는다", () => {
    const rand = dice(8),
      round = begin();
    pressThing(round, round.things[0].id);
    let told: number | null = null;
    for (let i = 0; i < 60 * 3 && round.things.length === 0; i += 1) {
      told = round.coming[0]?.spot ?? told;
      stepRound(round, DT, rand);
    }
    expect(told).not.toBeNull();
    expect(round.things[0].spot).toBe(told);
    expect(round.coming).toEqual([]);
  });

  it("방금 끈 자리에서는 → 바로 다시 솟지 않는다(알람도 고양이도)", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rand = dice(seed),
        round = begin();
      const left = new Map<number, number>();
      let seconds = 0;
      while (round.mode !== "clear" && seconds < 200) {
        const events = stepRound(round, DT, rand);
        seconds += DT;
        for (const event of events) {
          if (event.type !== "rise") continue;
          const since = seconds - (left.get(event.thing.spot) ?? -9);
          expect(since).toBeGreaterThan(1);
        }
        const hit = round.things.find((thing) => thing.kind !== "cat" && thing.state !== "snooze");
        if (!hit) continue;
        const events2 = pressThing(round, hit.id);
        if (events2.some((event) => event.type === "off")) left.set(hit.spot, seconds);
      }
    }
  });

  it("판마다 → 휴대폰 여덟, 도망가는 알람 여섯으로 같고 마지막 넷에는 휴대폰이 없다", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const rand = dice(seed),
        round = begin();
      const kinds: string[] = [round.things[0].kind];
      for (let i = 0; i < 60 * 200 && round.mode !== "clear"; i += 1) {
        for (const event of stepRound(round, DT, rand))
          if (event.type === "rise" && event.thing.kind !== "cat") kinds.push(event.thing.kind);
        const hit = round.things.find((thing) => thing.kind !== "cat" && thing.state !== "snooze");
        if (hit) pressThing(round, hit.id);
      }
      expect(kinds).toHaveLength(30);
      expect(kinds.filter((kind) => kind === "phone")).toHaveLength(8);
      expect(kinds.filter((kind) => kind === "runner")).toHaveLength(6);
      expect(kinds.slice(-4)).not.toContain("phone");
    }
  });

  it("자리마다 돌아가며 마구 두드리면 → 잠만 깨고 끝내 못 깬다", () => {
    const rand = dice(21),
      round = begin();
    for (let i = 0; i < 60 * 180 && round.mode !== "clear"; i += 1) {
      stepRound(round, DT, rand);
      if (i % 4 !== 0) continue;
      const spot = (i / 4) % SPOTS.length;
      const hit = round.things.find((thing) => thing.spot === spot && thing.state !== "snooze");
      if (hit) pressThing(round, hit.id);
      else pressEmpty(round);
    }
    expect(round.mode).not.toBe("clear");
    expect(round.count).toBeLessThan(10);
  });

  it("끝없이 → 서른 개를 넘어도 이어진다", () => {
    const round = begin(null);
    round.count = 40;
    const rand = dice(2);
    for (let i = 0; i < 60 * 4; i += 1) stepRound(round, DT, rand);
    expect(round.mode).toBe("play");
    expect(round.things.length).toBeGreaterThan(0);
  });

  it("벌떡 일어난 바로 뒤에는 → 하나만 솟고, 두 번째 벌떡부터는 둘만 되돌린다", () => {
    const rand = dice(6),
      round = begin();
    round.things = [];
    round.count = 27;
    round.sleep = 0.01;
    expect(pressEmpty(round).at(-1)).toEqual({ type: "flop", lost: 3 });
    let risen = 0;
    for (let i = 0; i < 60 * 6 && risen === 0; i += 1)
      risen = stepRound(round, DT, rand).filter((event) => event.type === "rise").length;
    expect(risen).toBe(1);
    round.sleep = 0.01;
    expect(pressEmpty(round).at(-1)).toEqual({ type: "flop", lost: 2 });
  });

  it("쓰지 않기로 한 자리에서는 → 솟지 않는다(눕힌 폰의 창틀)", () => {
    const rand = dice(12),
      round = begin();
    round.shut = [0];
    for (let i = 0; i < 60 * 120 && round.mode !== "clear"; i += 1) {
      for (const event of stepRound(round, DT, rand))
        if (event.type === "rise") expect(event.thing.spot).not.toBe(0);
      const hit = round.things.find((thing) => thing.kind !== "cat" && thing.state !== "snooze");
      if (hit) pressThing(round, hit.id);
    }
    expect(round.mode).toBe("clear");
  });
});

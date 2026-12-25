import { describe, expect, it } from "vitest";

import type { Rand, Round, RoundEvent } from "./round";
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
function dice(seed: number): Rand {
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
function playUntilClear(seed: number, delay: number, missEvery = Infinity, catEvery = Infinity) {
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
      freeAt = seconds + 0.22;
      if (taps % missEvery === 0) events.push(...pressEmpty(round));
      else events.push(...pressThing(round, thing.id));
      break;
    }
    flops += events.filter((event) => event.type === "flop").length;
  }
  return { seconds, flops, round };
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
    expect(pressThing(round, phone.id)).toEqual([]);
    const types: string[] = [];
    for (let i = 0; i < 95; i += 1)
      types.push(...stepRound(round, DT, dice(5)).map((event) => event.type));
    expect(types).toContain("again");
    expect(pressThing(round, phone.id)).toMatchObject([{ type: "off" }]);
    expect(round.count).toBe(1);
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
      expect(playUntilClear(seed, 0).seconds).toBeGreaterThan(31);
  });

  it("보통 손은 60~100초, 잘하는 손은 40~60초쯤에 깬다", () => {
    const mean = (delay: number, miss: number, cat: number) => {
      let sum = 0;
      for (let seed = 1; seed <= 30; seed += 1)
        sum += playUntilClear(seed, delay, miss, cat).seconds;
      return sum / 30;
    };
    const casual = mean(1, 6, 1),
      skilled = mean(0.5, 25, 20);
    expect(casual).toBeGreaterThan(60);
    expect(casual).toBeLessThan(100);
    expect(skilled).toBeGreaterThan(38);
    expect(skilled).toBeLessThan(60);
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
});

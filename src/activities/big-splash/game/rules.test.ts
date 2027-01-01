import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TARGET } from "../goal";
import type { Happening } from "./rules";
import { Diver, offUpright } from "./rules";
import type { Hand } from "./testing";
import { HANDS, masher, play, player } from "./testing";

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const TICK = 1 / 120;

/** 씨앗마다 한 판씩 논 시간과 틀린 수(짧은 차례) */
function rounds(make: (rng: () => number) => Hand, limit = 300) {
  const all = SEEDS.map((seed) => {
    const diver = new Diver(seeded(seed));
    const time = play(diver, make(seeded(seed + 900)), limit);
    return { time, misses: diver.misses, isClear: diver.isClear };
  });
  const sorted = (values: number[]) => values.sort((a, b) => a - b),
    times = sorted(all.map(({ time }) => time)),
    misses = sorted(all.map(({ misses: each }) => each));
  return {
    min: times[0],
    middle: times[100],
    max: times[199],
    misses: misses[100],
    clears: all.filter(({ isClear }) => isClear).length,
  };
}

/** 배우는 뜀을 건너뛴 몸을 쏘아 올려, 각이 angle 을 넘는 순간 뗀다. 물에 닿아 생긴 일들 */
function dive(angle: number, seed = 1): Happening[] {
  const diver = new Diver(seeded(seed), true),
    out: Happening[] = diver.begin();
  while (diver.phase === "air") {
    diver.isHeld = diver.angle < angle;
    out.push(...diver.advance(TICK));
  }
  return out;
}

describe("풍덩의 손", () => {
  it("한 번도 안 틀리는 기계 → 30초를 넘는다", () => {
    const found = rounds((rng) => player({ brave: 0.5, jitter: 0, blur: 0, lag: 0.1 }, rng));
    expect(found.min).toBeGreaterThan(30);
  });

  it("잘하는 손 → 가운데가 40~60초이고 거의 안 틀린다", () => {
    const found = rounds((rng) => player(HANDS.good, rng));
    expect(found.middle).toBeGreaterThan(40);
    expect(found.middle).toBeLessThan(60);
    expect(found.misses).toBeLessThanOrEqual(2);
  });

  it("보통 손 → 가운데가 55~85초이고 한 판에 여러 번 틀린다", () => {
    const found = rounds((rng) => player(HANDS.fair, rng));
    expect(found.middle).toBeGreaterThan(55);
    expect(found.middle).toBeLessThan(85);
    expect(found.misses).toBeGreaterThanOrEqual(2);
  });

  it("서툰 손 → 모두 130초 안에 깬다", () => {
    const found = rounds((rng) => player(HANDS.poor, rng));
    expect(found.clears).toBe(SEEDS.length);
    expect(found.max).toBeLessThan(130);
  });

  it("박자만 지켜 누르거나, 내내 누르거나, 가만히 있으면 → 130초 안에 못 깬다", () => {
    const beats = [
      [0.1, 0.1],
      [0.3, 0.3],
      [0.6, 0.3],
      [1, 0.5],
      [1.5, 0.5],
      [2, 0.8],
      [0.1, 1],
    ];
    for (const [down, up] of beats)
      expect(rounds((rng) => masher(down, up, rng), 130).clears).toBe(0);
    expect(rounds(() => () => true, 130).clears).toBe(0);
    expect(rounds(() => () => false, 130).clears).toBe(0);
  });
});

describe("규칙을 모르는 손", () => {
  it("처음 온 손이 톡톡, 꾹, 가만히 → 10초 동안 0점", () => {
    const taps = [
      [0.04, 0.2],
      [0.08, 0.25],
      [0.1, 0.3],
      [0.15, 0.2],
    ];
    for (const seed of SEEDS) {
      const hands = [
        ...taps.map(([down, up]) => masher(down, up, seeded(seed))),
        () => true,
        () => false,
      ];
      for (const hand of hands) {
        const diver = new Diver(seeded(seed));
        play(diver, hand, 10);
        expect(diver.score).toBe(0);
      }
    }
  });

  it("깨 본 손이라도 가볍게 톡톡, 꾹, 가만히 → 10초 동안 0점", () => {
    for (const seed of SEEDS) {
      const taps = masher(0.08, 0.25, seeded(seed));
      for (const hand of [taps, () => true, () => false]) {
        const diver = new Diver(seeded(seed), true);
        play(diver, hand, 10);
        expect(diver.score).toBe(0);
      }
    }
  });
});

describe("배우는 뜀", () => {
  it("누르지 않으면 → 꼭대기에 떠서 누를 때까지 기다린다", () => {
    const diver = new Diver(seeded(1));
    diver.begin();
    for (let t = 0; t < 20; t += TICK) diver.advance(TICK);
    expect(diver.cue).toBe("hold");
    expect(diver.phase).toBe("air");
  });

  it("누르고 있으면 → 똑바로 섰을 때 멈춰 떼기를 기다리고, 떼면 한 바퀴가 점수가 된다", () => {
    const diver = new Diver(seeded(1)),
      out = diver.begin();
    diver.isHeld = true;
    while (diver.cue !== "release") diver.advance(TICK);
    expect(offUpright(diver.angle)).toBeLessThan(0.1);
    for (let t = 0; t < 1; t += TICK) diver.advance(TICK);
    expect(diver.cue).toBe("release");
    diver.isHeld = false;
    while (diver.phase === "air") out.push(...diver.advance(TICK));
    expect(out).toContainEqual(expect.objectContaining({ type: "clean", flips: 1 }));
    expect(diver.score).toBe(1);
    expect(diver.isLesson).toBe(false);
  });

  it("떼지 않으면 → 만 채로 떨어지고, 다음에도 배우는 뜀이다", () => {
    const diver = new Diver(seeded(1)),
      types: string[] = [];
    diver.begin();
    diver.isHeld = true;
    while (diver.jumps < 2) types.push(...diver.advance(TICK).map(({ type }) => type));
    expect(types).toContain("ball");
    expect(diver.isLesson).toBe(true);
    expect(diver.misses).toBe(0);
  });
});

describe("Diver", () => {
  it("불이 켜졌을 때 떼면 → 어느 장에서든 들어가고, 보이던 바퀴 수가 그대로 점수다", () => {
    let lit = 0;
    for (const act of [1, 2, 3, 4])
      for (let ticks = 20; ticks < 200; ticks += 1) {
        const diver = new Diver(seeded(5), true);
        diver.act = act;
        diver.begin();
        diver.isHeld = true;
        for (let i = 0; i < ticks; i += 1) diver.advance(TICK);
        if (diver.phase !== "air" || !diver.isLit) continue;
        lit += 1;
        const { flips } = diver;
        diver.isHeld = false;
        while (diver.phase === "air") diver.advance(TICK);
        expect(diver.score).toBe(flips);
      }
    expect(lit).toBeGreaterThan(40);
  });

  it("불이 꺼지고 50ms 안에 떼도 → 받아 준다", () => {
    for (const act of [1, 2, 3, 4]) {
      const diver = new Diver(seeded(5), true);
      diver.act = act;
      diver.begin();
      diver.isHeld = true;
      while (!diver.isLit) diver.advance(TICK);
      while (diver.isLit) diver.advance(TICK);
      for (let t = 0; t < 0.05 - TICK; t += TICK) diver.advance(TICK);
      diver.isHeld = false;
      diver.advance(TICK);
      expect(diver.isSet).toBe(true);
    }
  });

  it("누운 채 떼면 → 배치기이고, 덜 돌았으면 EARLY 더 돌았으면 LATE", () => {
    const early = dive(Math.PI * 2 - 1.1),
      late = dive(Math.PI * 2 + 1.3);
    expect(early).toContainEqual(expect.objectContaining({ type: "flop", isEarly: true }));
    expect(late).toContainEqual(expect.objectContaining({ type: "flop", isEarly: false }));
  });

  it("반 바퀴만 돌고 똑바로 들어가면 → 점수가 없다", () => {
    const types = dive(Math.PI - 0.05).map(({ type }) => type);
    expect(types).toContain("dry");
    expect(types).not.toContain("clean");
  });

  it("끝까지 누르고 있으면 → 만 채로 풍덩, 세지 않는다", () => {
    const types = dive(Infinity).map(({ type }) => type);
    expect(types).toContain("ball");
    expect(types).not.toContain("clean");
  });

  it("기운 채 떼었다가 다시 눌러 똑바로 세우면 → 들어간다", () => {
    const diver = new Diver(seeded(5), true);
    diver.begin();
    diver.isHeld = true;
    while (diver.angle < Math.PI * 2 - 1.2) diver.advance(TICK);
    diver.isHeld = false;
    for (let i = 0; i < 10; i += 1) diver.advance(TICK);
    expect(diver.isSet).toBe(false);
    diver.isHeld = true;
    while (!diver.isLit) diver.advance(TICK);
    diver.isHeld = false;
    while (diver.phase === "air") diver.advance(TICK);
    expect(diver.score).toBe(1);
  });

  it("방해는 바로 이어서 되풀이되지 않는다", () => {
    for (const seed of SEEDS) {
      const diver = new Diver(seeded(seed)),
        hand = player(HANDS.fair, seeded(seed));
      let last = "none";
      diver.begin();
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        for (const event of diver.advance(TICK)) {
          if (event.type !== "launch") continue;
          const { twist } = event.jump;
          if (twist !== "none" && twist !== "sky") expect(twist).not.toBe(last);
          last = twist;
        }
      }
    }
  });

  it("한 번도 누르지 않으면 → 선 채로 떨어져 벌도 점수도 없다", () => {
    const diver = new Diver(seeded(3));
    diver.begin();
    for (let t = 0; t < 2.6; t += TICK) diver.advance(TICK);
    expect(diver.score).toBe(0);
    expect(diver.misses).toBe(0);
  });

  it("남은 시간 → 딸꾹까지 셈해 실제로 닿는 때와 같다", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const diver = new Diver(seeded(seed), true),
        hand = player(HANDS.good, seeded(seed));
      diver.begin();
      let guess = diver.left,
        flown = 0;
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        const wasAir = diver.phase === "air";
        diver.advance(TICK);
        if (wasAir) flown += TICK;
        if (wasAir && diver.phase !== "air") expect(Math.abs(flown - guess)).toBeLessThan(0.06);
        if (!wasAir && diver.phase === "air") {
          guess = diver.left;
          flown = 0;
        }
      }
    }
  });

  it("갈매기는 물에 닿기 0.6초보다 앞서 부딪힌다 → 고칠 틈이 있다", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const diver = new Diver(seeded(seed)),
        hand = player(HANDS.fair, seeded(seed));
      diver.begin();
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        for (const { type } of diver.advance(TICK))
          if (type === "gull") expect(diver.left).toBeGreaterThan(0.6);
      }
    }
  });

  it("마지막은 늘 구름 위까지 오르는 한 번이고, 목표에서 멈춘다", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const diver = new Diver(seeded(seed));
      play(diver, player(HANDS.good, seeded(seed)));
      expect(diver.jump.twist).toBe("sky");
      expect(diver.score).toBe(TARGET);
    }
  });

  it("한 장에서 같은 일은 네 번까지이고, 새 일이 먼저 나온다", () => {
    for (const seed of SEEDS) {
      const diver = new Diver(seeded(seed)),
        hand = player(HANDS.poor, seeded(seed));
      let act = 0;
      const seen: string[] = [];
      diver.begin();
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        for (const event of diver.advance(TICK)) {
          if (event.type !== "launch" || diver.act === 0) continue;
          const { twist } = event.jump;
          if (twist === "sky") continue;
          if (diver.act !== act) {
            act = diver.act;
            seen.length = 0;
            if (act <= 3) expect(twist).toBe(diver.twists[act - 1]);
          }
          seen.push(twist);
          const same = seen.filter((each) => each === twist);
          if (twist !== "none") expect(same.length).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it("씨앗이 다르면 → 일이 생기는 차례가 다르다", () => {
    const orders = SEEDS.map((seed) => new Diver(seeded(seed)).twists.join());
    expect(new Set(orders).size).toBe(6);
  });

  it("offUpright: 발부터든 머리부터든 수직이면 0, 누우면 가장 크다", () => {
    expect(offUpright(Math.PI * 3)).toBeCloseTo(0);
    expect(offUpright(Math.PI * 1.5)).toBeCloseTo(Math.PI / 2);
  });
});

import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TARGET } from "../goal";
import type { Happening } from "./rules";
import { Diver, LATE, offUpright } from "./rules";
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

/** 첫 번 쏘아 올려진 뒤 down 초 동안 누르고 떼면 일어나는 일 */
function firstJump(down: number, seed = 1): Happening[] {
  const diver = new Diver(seeded(seed)),
    out: Happening[] = diver.begin();
  for (let t = 0; t < 2.6; t += TICK) {
    diver.isHeld = t < down;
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

describe("Diver", () => {
  it("배우는 번에 초록일 때 떼면 → 1/120초마다 언제 떼도 들어간다", () => {
    let greens = 0;
    for (let ticks = 6; ticks < 220; ticks += 1) {
      const diver = new Diver(seeded(1));
      diver.begin();
      diver.isHeld = true;
      for (let i = 0; i < ticks; i += 1) diver.advance(TICK);
      if (diver.phase !== "air" || !diver.isLined) continue;
      greens += 1;
      diver.isHeld = false;
      const ends: string[] = [];
      while (diver.phase === "air") ends.push(...diver.advance(TICK).map(({ type }) => type));
      expect(ends).toContain("clean");
    }
    expect(greens).toBeGreaterThan(120);
  });

  it("초록이 지나고 50ms 안에 떼면 → 어느 장에서든 들어간다", () => {
    const found = { late: 0, lost: 0 };
    for (const seed of SEEDS) {
      const rng = seeded(seed),
        hand = player(HANDS.fair, rng),
        diver = new Diver(seeded(seed));
      let green = Infinity,
        isLate = false,
        wasHeld = false;
      diver.begin();
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        const isLined = diver.phase === "air" && diver.isHeld && diver.isLined;
        if (isLined) green = 0;
        else green += TICK;
        if (diver.isHeld) isLate = false;
        else if (wasHeld && diver.phase === "air") isLate = green <= 0.05;
        wasHeld = diver.isHeld;
        for (const { type } of diver.advance(TICK)) {
          if (type === "launch") green = Infinity;
          if (!isLate || !["clean", "flop", "ball"].includes(type)) continue;
          found.late += 1;
          if (type !== "clean") found.lost += 1;
        }
      }
    }
    expect(found.late).toBeGreaterThan(300);
    expect(found.lost).toBe(0);
  });

  it("초록이 지난 지 오래되어 떼면 → 받아 주지 않고, 몸이 튀지도 않는다", () => {
    let lost = 0,
      saved = 0;
    for (let late = 1; late <= 16; late += 1) {
      const diver = new Diver(seeded(4)),
        // 배우는 번의 도움이 없는 장에서 잰다
        waited = late * TICK;
      diver.act = 4;
      diver.begin();
      diver.isHeld = true;
      while (diver.left > 0.5 || !diver.isLined) diver.advance(TICK);
      while (diver.isLined) diver.advance(TICK);
      for (let i = 1; i < late; i += 1) diver.advance(TICK);
      diver.isHeld = false;
      const ends: string[] = [];
      while (diver.phase === "air") {
        const before = diver.angle;
        ends.push(...diver.advance(TICK).map(({ type }) => type));
        expect(Math.abs(diver.angle - before)).toBeLessThan(0.2);
      }
      const isClean = ends.includes("clean");
      if (isClean) saved += 1;
      else lost += 1;
      if (waited < LATE - TICK) expect(isClean).toBe(true);
    }
    expect(saved).toBeLessThan(11);
    expect(lost).toBeGreaterThan(4);
  });

  it("배우는 번은 물에 닿기 0.2초 앞까지만 떼면 → 거의 언제나 들어간다", () => {
    for (let down = 0.15; down < 1.55; down += 1 / 60) {
      const ends = firstJump(down).filter(({ type }) => type === "clean" || type === "flop");
      expect(ends[0]?.type).toBe("clean");
    }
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

  it("끝까지 누르고 있으면 → 만 채로 풍덩, 세지 않는다", () => {
    const types = firstJump(9).map(({ type }) => type);
    expect(types).toContain("ball");
    expect(types).not.toContain("clean");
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
      const diver = new Diver(seeded(seed)),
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

  it("landing 은 손을 뗀 채 두면 실제로 닿는 각과 같다(갈매기·딸꾹까지)", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const diver = new Diver(seeded(seed)),
        hand = player(HANDS.fair, seeded(seed));
      let seen: number | null = null;
      diver.begin();
      while (!diver.isClear && diver.time < 200) {
        diver.isHeld = hand(diver, TICK);
        const wasAir = diver.phase === "air",
          { act } = diver;
        if (diver.isHeld) seen = null;
        diver.advance(TICK);
        if (wasAir && diver.phase !== "air" && seen !== null && act > 0)
          expect(Math.abs(seen - diver.angle)).toBeLessThan(0.1);
        if (diver.phase !== "air") seen = null;
        else if (!diver.isHeld) seen ??= diver.landing;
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

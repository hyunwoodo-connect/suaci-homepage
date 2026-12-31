import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TURNS } from "../goal";
import { CALM, Spin, Stirrer } from "./rules";

const DT = 1 / 60;
type Hand = (spin: Spin, time: number) => number;

function play(hand: Hand, limit = 180, seed = 3): number {
  const spin = new Spin(seeded(seed));
  while (spin.time < limit) {
    spin.advance(DT, hand(spin, spin.time));
    if (spin.isClear) return spin.time;
  }
  return Infinity;
}

/** 후프를 보고 조금씩 당기는 손. late: 방향이 바뀐 것을 알아채는 시간, best: 낼 수 있는 가장 빠른 손 */
function looker(best: number, lead: number, late: number): Hand {
  let way = 1,
    seen = 0,
    slow = 0;
  return (spin) => {
    if (spin.way !== way) {
      seen += DT;
      if (seen >= late) {
        way = spin.way;
        seen = 0;
      }
    }
    slow = spin.tempo === "slow" ? slow + DT : 0;
    const most = slow >= late ? Math.min(best, CALM - 0.15) : best;
    return way * Math.min(most, spin.speed + lead);
  };
}

describe("Spin", () => {
  it("잘하는 손과 서툰 손 → 기록이 갈리고 서툰 손도 2분 안에 깬다", () => {
    const good = play(looker(2.8, 0.7, 0.2)),
      usual = play(looker(1.9, 0.5, 0.45)),
      poor = play(looker(1.35, 0.4, 0.8));
    expect(good).toBeLessThan(60);
    expect(poor).toBeLessThan(120);
    expect(poor - good).toBeGreaterThan(20);
  });

  it("한쪽으로만 도는 손 → 얼마나 빠르든 못 깬다", () => {
    for (const rate of [0.8, 1.2, 1.6, 2, 2.6, 4])
      for (const way of [1, -1]) expect(play(() => rate * way)).toBe(Infinity);
  });

  it("보지 않고 이쪽저쪽 번갈아 도는 손 → 못 깬다", () => {
    for (const every of [1, 2, 3, 5, 7])
      for (const rate of [1.4, 2])
        expect(play((_, t) => (Math.floor(t / every) % 2 === 0 ? rate : -rate))).toBe(Infinity);
  });

  it("마지막 판에서 손을 떼면 → 떨어지고 더 돌지 않는다", () => {
    const spin = new Spin(seeded(1));
    spin.turns = 90;
    spin.stage = 4;
    spin.speed = 2.5;
    spin.advance(DT, 2.5);
    for (let t = 0; t < 60; t += DT) spin.advance(DT, 0);
    expect(spin.isClear).toBe(false);
    expect(spin.turns).toBeLessThan(TURNS);
  });

  it("신나서 처음부터 아주 빨리 돌리면 → 놓치지 않고 바퀴가 쌓인다", () => {
    for (const rate of [2, 3, 4, 5]) {
      const spin = new Spin(seeded(1));
      while (spin.time < 10) spin.advance(DT, rate);
      expect(spin.misses).toBe(0);
      expect(spin.turns).toBeGreaterThan(10);
    }
  });

  it("방향은 보지만 세게만 돌리는 손 → 갇히지 않고 2분 안에 깬다", () => {
    for (const rate of [2.5, 3.2, 4]) {
      let way = 1,
        seen = 0;
      const seconds = play((spin) => {
        seen = spin.way === way ? 0 : seen + DT;
        if (seen > 0.4) way = spin.way;
        return way * rate;
      });
      expect(seconds).toBeLessThan(120);
    }
  });

  it("마지막 판에서 94바퀴에 손을 놓으면 → 저절로 도는 바퀴로 깨지지 않는다", () => {
    const spin = new Spin(seeded(1));
    spin.turns = 94;
    spin.stage = 4;
    spin.speed = 3.4;
    spin.advance(DT, 3.4);
    for (let t = 0; t < 30; t += DT) spin.advance(DT, 0);
    expect(spin.isClear).toBe(false);
  });

  it("다른 판 → 방향이 바뀌는 때가 다르다", () => {
    const flips = (seed: number) => {
      const spin = new Spin(seeded(seed)),
        hand = looker(2, 0.6, 0.2),
        at: number[] = [];
      while (!spin.isClear && spin.time < 120)
        for (const event of spin.advance(DT, hand(spin, spin.time)))
          if (event.type === "flip") at.push(Math.round(spin.turns));
      return at.join(" ");
    };
    expect(flips(1)).not.toBe(flips(2));
  });

  it("방향만 보고 늘 빠르게 돌리는 손 → 느린 박자에서 후프가 벗겨지고, 박자를 듣는 손보다 늦다", () => {
    const deaf = (seed: number) => {
      const spin = new Spin(seeded(seed));
      while (!spin.isClear && spin.time < 180) spin.advance(DT, spin.way * (spin.speed + 0.7));
      return spin;
    };
    for (const seed of [1, 2, 3, 4, 5]) {
      const spin = deaf(seed);
      expect(spin.misses).toBeGreaterThan(0);
      expect(spin.time).toBeGreaterThan(play(looker(9, 0.7, 0.3), 180, seed) + 3);
      expect(spin.time).toBeLessThan(120);
    }
  });

  it("처음에는 → 손을 대기 전까지 떨어지지 않는다", () => {
    const spin = new Spin(seeded(1));
    for (let t = 0; t < 10; t += DT) spin.advance(DT, 0);
    expect(spin.misses).toBe(0);
  });
});

describe("Stirrer", () => {
  const draw = (path: (t: number) => readonly [number, number], seconds = 2) => {
    const stir = new Stirrer();
    stir.down(...path(0));
    for (let t = DT; t < seconds; t += DT) {
      stir.move(...path(t));
      stir.settle(DT);
    }
    return stir.rate;
  };

  it("1초에 한 바퀴 반 그리는 원 → 어느 쪽인지와 빠르기를 읽는다", () => {
    const circle = (way: number) => (t: number) =>
      [
        100 + 60 * Math.cos(t * 3 * Math.PI * way),
        100 + 60 * Math.sin(t * 3 * Math.PI * way),
      ] as const;
    expect(draw(circle(1))).toBeCloseTo(1.5, 0);
    expect(draw(circle(-1))).toBeCloseTo(-1.5, 0);
  });

  it("납작한 타원과 아주 작은 원 → 돌지 않은 것으로 읽는다", () => {
    const oval = (wide: number, tall: number) => (t: number) =>
      [100 + wide * Math.cos(t * 9), 100 + tall * Math.sin(t * 9)] as const;
    expect(Math.abs(draw(oval(70, 8)))).toBeLessThan(0.3);
    expect(Math.abs(draw(oval(5, 5)))).toBeLessThan(0.3);
    expect(draw(oval(60, 35))).toBeGreaterThan(1);
  });

  it("좌우로 비비는 손 → 돌지 않은 것으로 읽는다", () => {
    const rate = draw((t) => [100 + 90 * Math.sin(t * 25), 100 + 2 * Math.sin(t * 13)]);
    expect(Math.abs(rate)).toBeLessThan(0.4);
  });
});

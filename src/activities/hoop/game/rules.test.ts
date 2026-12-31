import { describe, expect, it } from "vitest";

import { TURNS } from "../goal";
import { Spin, Stirrer } from "./rules";

const DT = 1 / 60;
type Hand = (spin: Spin, time: number) => number;

function play(hand: Hand, limit = 180): number {
  const spin = new Spin();
  while (spin.time < limit) {
    spin.advance(DT, hand(spin, spin.time));
    if (spin.isClear) return spin.time;
  }
  return Infinity;
}

/** 후프를 보고 조금씩 당기는 손. late: 방향이 바뀐 것을 알아채는 시간, best: 낼 수 있는 가장 빠른 손 */
function looker(best: number, lead: number, late: number): Hand {
  let way = 1,
    seen = 0;
  return (spin) => {
    if (spin.way !== way) {
      seen += DT;
      if (seen >= late) {
        way = spin.way;
        seen = 0;
      }
    }
    return way * Math.min(best, spin.speed + lead);
  };
}

describe("Spin", () => {
  it("잘하는 손과 서툰 손 → 기록이 갈리고 서툰 손도 2분 안에 깬다", () => {
    const good = play(looker(2.8, 0.7, 0.2)),
      usual = play(looker(1.9, 0.5, 0.45)),
      poor = play(looker(1.35, 0.4, 0.8));
    console.info("hoop", good.toFixed(0), usual.toFixed(0), poor.toFixed(0));
    expect(good).toBeLessThan(60);
    expect(poor).toBeLessThan(120);
    expect(poor - good).toBeGreaterThan(20);
  });

  it("한쪽으로만 도는 손 → 얼마나 빠르든 못 깬다", () => {
    for (const rate of [0.8, 1.2, 1.6, 2, 2.6, 4])
      for (const way of [1, -1]) expect(play(() => rate * way)).toBe(Infinity);
  });

  it("보지 않고 이쪽저쪽 번갈아 도는 손 → 못 깬다", () => {
    for (const every of [1, 2, 3, 5, 7, 9])
      for (const rate of [1.4, 2])
        expect(play((_, t) => (Math.floor(t / every) % 2 === 0 ? rate : -rate))).toBe(Infinity);
  });

  it("마지막 판에서 손을 떼면 → 떨어지고 더 돌지 않는다", () => {
    const spin = new Spin();
    spin.turns = 90;
    spin.stage = 3;
    spin.speed = 2.5;
    spin.advance(DT, 2.5);
    for (let t = 0; t < 60; t += DT) spin.advance(DT, 0);
    expect(spin.isClear).toBe(false);
    expect(spin.turns).toBeLessThan(TURNS);
  });

  it("처음에는 → 손을 대기 전까지 떨어지지 않는다", () => {
    const spin = new Spin();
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

  it("좌우로 비비는 손 → 돌지 않은 것으로 읽는다", () => {
    const rate = draw((t) => [100 + 90 * Math.sin(t * 25), 100 + 2 * Math.sin(t * 13)]);
    expect(Math.abs(rate)).toBeLessThan(0.4);
  });
});

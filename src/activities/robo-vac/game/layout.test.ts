import { describe, expect, it } from "vitest";

import { makeLayout, PAR_MARKS, PAR_SPREAD_MS } from "./layout";
import { distancesFrom, gap } from "./room";
import { BALL_CLEARANCE, BALL_WAVE, GOAL, SOCKS_AT, WAVE_SIZE, WAVES } from "./rules";

const SEEDS = Array.from({ length: 40 }, (_, k) => k * 7919 + 1);
const layouts = SEEDS.map((seed) => makeLayout(seed));

describe("배치", () => {
  it("먼지는 다섯 묶음에 열 개씩, 모두 50개(시작 화면의 수와 같다)", () => {
    for (const layout of layouts) {
      expect(layout.waves).toHaveLength(WAVES);
      for (const dust of layout.waves) expect(new Set(dust).size).toBe(WAVE_SIZE);
      expect(layout.waves.flat()).toHaveLength(GOAL);
    }
  });

  it("먼지는 가구·충전대 위에 놓이지 않고, 양말이 있어도 모두 닿을 수 있다(깰 수 없는 판이 없다)", () => {
    for (const layout of layouts) {
      layout.waves.forEach((dust, wave) => {
        const socks = new Set(layout.socks.slice(0, wave + 1).flat());
        const far = distancesFrom(layout.room, layout.room.start, socks);
        for (const cell of dust) {
          expect(layout.room.blocked[cell]).toBe(false);
          expect(far[cell]).toBeGreaterThanOrEqual(0);
        }
      });
    }
  });

  it("양말은 정해 둔 묶음에만 떨어지고, 그때와 그 뒤의 먼지 자리를 덮지 않는다", () => {
    for (const layout of layouts) {
      layout.socks.forEach((socks, wave) => {
        expect(socks.length).toBeLessThanOrEqual(SOCKS_AT[wave] ?? 0);
        const later = new Set(layout.waves.slice(Math.max(0, wave - 1)).flat());
        for (const sock of socks) expect(later.has(sock)).toBe(false);
      });
      expect(layout.socks.flat().length).toBeGreaterThanOrEqual(2);
    }
  });

  it("공은 빈 바닥으로 굴러 들어온다 — 그때 청소기가 있을 수 있는 자리에서 네 칸은 떨어져서", () => {
    for (const layout of layouts) {
      const { cell } = layout.ball,
        socks = layout.socks.flat();
      expect(layout.room.blocked[cell]).toBe(false);
      expect(socks.includes(cell)).toBe(false);
      for (const spot of layout.waves[BALL_WAVE - 1])
        expect(gap(cell, spot)).toBeGreaterThanOrEqual(BALL_CLEARANCE);
    }
  });

  it("첫 묶음은 판마다 같다 — 시작 전에 오래 들여다봐도 얻을 것이 없다", () => {
    const first = (seed: number) => {
      const { room, waves } = makeLayout(seed);
      return waves[0].map((cell) => cell - room.start);
    };
    expect(first(1)).toEqual(first(2));
    expect(first(1)).toEqual(first(999));
  });

  it("같은 씨앗은 같은 판, 다른 씨앗은 다른 판", () => {
    expect(makeLayout(5)).toEqual(makeLayout(5));
    expect(makeLayout(5).waves[1]).not.toEqual(makeLayout(6).waves[1]);
  });

  it("운이 기록을 가르지 않는다: 가장 잘 돌았을 때의 시간이 어느 판이든 0.4초 안쪽으로 같다", () => {
    const mark = PAR_MARKS[WAVES - 1];
    for (const layout of layouts) {
      const off = Math.abs(layout.parMs - mark);
      expect(off).toBeLessThanOrEqual(PAR_SPREAD_MS);
    }
  });
});

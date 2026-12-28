import { describe, expect, it } from "vitest";

import { isOut, mirror, occupancy, readBoard } from "./board";
import { BACK_POOL, openBoard, pickBoard, pickBoards, POOL } from "./pool";
import { BACK_MOVES, DAYS } from "./rules";
import { movesLeft } from "./solver";
import { greedyHand, openHand } from "./testing/hands";
import { mashMedian, seeded } from "./testing/mine";

/** 판마다 풀이 탐색·마구 밀기를 돌리는 테스트에 주는 시간 — 다른 일로 기계가 바쁠 때도 넉넉하게 */
const SLOW_MS = 60000;

const count = (text: string, length: number) =>
    readBoard(text).cars.filter((car) => car.length === length).length,
  pillars = (text: string) => readBoard(text).pillars.length;

describe("판은 풀리는 것만, 날마다 같은 어려움으로", () => {
  it("날마다 판이 넉넉하고 같은 판이 없다", () => {
    expect(POOL).toHaveLength(DAYS.length);
    for (const day of POOL) {
      expect(day.length).toBeGreaterThanOrEqual(12);
      expect(new Set(day).size).toBe(day.length);
    }
  });

  it(
    "모든 판이 풀리고, 최소 수가 딱 그날의 수다(뒤집은 판도)",
    () => {
      for (const [at, day] of POOL.entries())
        for (const text of day) {
          const board = readBoard(text);
          expect(occupancy(board), text).not.toBeNull();
          expect(isOut(board), text).toBe(false);
          expect(movesLeft(board), text).toBe(DAYS[at].moves);
          expect(movesLeft(mirror(board)), text).toBe(DAYS[at].moves);
        }
    },
    SLOW_MS,
  );

  it("하루의 판은 차·버스·기둥의 수가 같다", () => {
    for (const day of POOL) {
      const shapes = day.map((text) => [count(text, 2), count(text, 3), pillars(text)].join("/"));
      expect(new Set(shapes).size).toBe(1);
    }
  });

  it("날이 갈수록 새것이 나온다 — 화요일에 버스, 목요일에 기둥", () => {
    expect(count(POOL[0][0], 3)).toBe(0);
    expect(count(POOL[1][0], 3)).toBeGreaterThan(0);
    expect(pillars(POOL[2][0])).toBe(0);
    expect(pillars(POOL[3][0])).toBeGreaterThan(0);
  });

  it(
    "보지 않고 마구 밀어서는 오래 걸린다 — 수요일부터는 어느 판이든 한 판에 30초를 넘긴다(가운데값)",
    () => {
      const random = seeded(2026);
      for (const day of POOL.slice(2))
        for (const text of day) {
          const board = readBoard(text);
          expect(mashMedian(board, random, greedyHand, 41), text).toBeGreaterThan(30);
        }
    },
    SLOW_MS,
  );

  it(
    "빈 데로만 골라 밀어도(엉덩방아 없이) 길을 안 보면 오래 걸린다 — 수요일부터는 20초를 넘긴다(가운데값)",
    () => {
      const random = seeded(77);
      for (const day of POOL.slice(2))
        for (const text of day) {
          const board = readBoard(text);
          expect(mashMedian(board, random, openHand, 41), text).toBeGreaterThan(20);
        }
    },
    SLOW_MS,
  );
});

describe("깬 적이 있는 사람의 월요일", () => {
  it(
    "판이 넉넉하고, 모두 딱 세 수에 풀린다(뒤집은 판도)",
    () => {
      expect(BACK_POOL.length).toBeGreaterThanOrEqual(12);
      expect(new Set(BACK_POOL).size).toBe(BACK_POOL.length);
      for (const text of BACK_POOL) {
        const board = readBoard(text);
        expect(movesLeft(board), text).toBe(BACK_MOVES);
        expect(movesLeft(mirror(board)), text).toBe(BACK_MOVES);
      }
    },
    SLOW_MS,
  );

  it("처음 하는 사람은 두 수짜리, 깬 적이 있으면 세 수짜리에서 고른다", () => {
    const random = seeded(9);
    for (let k = 0; k < 30; k += 1) {
      expect(POOL[0]).toContain(pickBoards(random)[0]);
      expect(BACK_POOL).toContain(pickBoards(random, [], true)[0]);
    }
  });
});

describe("판 고르기", () => {
  it("피할 것을 다 빼면 남는 판이 없을 때도 지금 깔린 판만은 피해서 고른다", () => {
    const floor = POOL[1],
      random = seeded(6);
    for (let k = 0; k < 50; k += 1) {
      const picked = pickBoard(floor, random, floor);
      expect(floor).toContain(picked);
      expect(picked).not.toBe(floor.at(-1));
    }
  });

  it("날마다 하나씩, 그날의 판에서 고른다", () => {
    const picked = pickBoards(seeded(1));
    expect(picked).toHaveLength(DAYS.length);
    for (const [at, text] of picked.entries()) expect(POOL[at]).toContain(text);
  });

  it("바로 앞 판에 나온 판은 또 나오지 않는다", () => {
    const random = seeded(3);
    let last = pickBoards(random);
    for (let k = 0; k < 200; k += 1) {
      const next = pickBoards(random, last);
      for (const text of next) expect(last).not.toContain(text);
      last = next;
    }
  });

  it("펼 때 반은 뒤집는다 — 내 차가 2열이나 3열에 선다", () => {
    const random = seeded(5),
      lanes = new Set<number>();
    for (let k = 0; k < 40; k += 1) lanes.add(openBoard(POOL[0][0], random).cars[0].lane);
    expect([...lanes].sort()).toEqual([2, 3]);
  });
});

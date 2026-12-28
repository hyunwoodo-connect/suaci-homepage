import { describe, expect, it } from "vitest";

import { isOut, mirror, occupancy, readBoard } from "./board";
import { BACK_POOL, openBoard, pickBoard, pickBoards, POOL } from "./pool";
import { BACK_MOVES, FLOORS } from "./rules";
import { movesLeft } from "./solver";
import { endsHand, greedyHand, rushRate } from "./testing/hands";
import { flailMedian, RUSH, seeded } from "./testing/mine";

/** 판마다 풀이 탐색·마구 밀기를 돌리는 테스트에 주는 시간 — 다른 일로 기계가 바쁠 때도 넉넉하게 */
const SLOW_MS = 60000;

const count = (text: string, length: number) =>
  readBoard(text).cars.filter((car) => car.length === length).length;

describe("판은 풀리는 것만, 층마다 같은 어려움으로", () => {
  it("층마다 판이 넉넉하고 같은 판이 없다", () => {
    expect(POOL).toHaveLength(FLOORS.length);
    for (const floor of POOL) {
      expect(floor.length).toBeGreaterThanOrEqual(12);
      expect(new Set(floor).size).toBe(floor.length);
    }
  });

  it(
    "모든 판이 풀리고, 최소 수가 딱 그 층의 수다(뒤집은 판도)",
    () => {
      for (const [at, floor] of POOL.entries())
        for (const text of floor) {
          const board = readBoard(text);
          expect(occupancy(board), text).not.toBeNull();
          expect(isOut(board), text).toBe(false);
          expect(movesLeft(board), text).toBe(FLOORS[at].moves);
          expect(movesLeft(mirror(board)), text).toBe(FLOORS[at].moves);
        }
    },
    SLOW_MS,
  );

  it("한 층의 판은 차·트럭·기둥의 수가 같다", () => {
    for (const floor of POOL) {
      const shapes = floor.map(
        (text) => `${count(text, 2)}/${count(text, 3)}/${readBoard(text).pillars.length}`,
      );
      expect(new Set(shapes).size).toBe(1);
    }
  });

  it("층이 오를수록 새것이 나온다 — 2층에 트럭, 1층에 기둥", () => {
    expect(count(POOL[0][0], 3)).toBe(0);
    expect(count(POOL[1][0], 3)).toBeGreaterThan(0);
    expect(readBoard(POOL[1][0]).pillars).toHaveLength(0);
    expect(readBoard(POOL[2][0]).pillars.length).toBeGreaterThan(0);
  });

  it(
    "마구 밀어서는 좀처럼 안 풀린다 — 지하 2층은 300수, 1층은 500수를 넘긴다(가운데값)",
    () => {
      const random = seeded(2026),
        median = (text: string, cap: number) => flailMedian(readBoard(text), random, 41, cap);
      for (const text of POOL[1]) expect(median(text, 320), text).toBeGreaterThan(300);
      for (const text of POOL[2]) expect(median(text, 520), text).toBeGreaterThan(500);
    },
    SLOW_MS,
  );
});

describe("밀기에 제한이 있는 층", () => {
  it("밀기는 최소 수의 두 배다 — 첫 층만 제한이 없다", () => {
    expect(FLOORS[0].pushes).toBeNull();
    for (const floor of FLOORS.slice(1)) expect(floor.pushes).toBe(floor.moves * 2);
  });

  it(
    "생각 없는 손이 그 밀기 안에 빼는 일은 어느 판에서나 드물다 — 유독 쉬운 판이 없다",
    () => {
      const random = seeded(77);
      for (const [at, floor] of POOL.entries()) {
        const pushes = FLOORS[at].pushes;
        if (pushes === null) continue;
        // 캘 때의 위 끝에, 적게 돌려 생기는 흔들림만큼 여유를 둔다
        const limit = RUSH[at - 1] * 2 + 0.01;
        for (const text of floor) {
          const board = readBoard(text);
          expect(rushRate(board, greedyHand, pushes, 200, random), text).toBeLessThan(limit);
          expect(rushRate(board, endsHand, pushes, 200, random), text).toBeLessThan(limit);
        }
      }
    },
    SLOW_MS,
  );
});

describe("깬 적이 있는 사람의 첫 층", () => {
  it(
    "판이 넉넉하고, 모두 딱 네 수에 풀린다(뒤집은 판도)",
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

  it("처음 하는 사람은 세 수짜리, 깬 적이 있으면 네 수짜리에서 고른다", () => {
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

  it("층마다 하나씩, 그 층의 판에서 고른다", () => {
    const picked = pickBoards(seeded(1));
    expect(picked).toHaveLength(FLOORS.length);
    for (const [at, text] of picked.entries()) expect(POOL[at]).toContain(text);
  });

  it("바로 앞 판에 나온 층은 또 나오지 않는다", () => {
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

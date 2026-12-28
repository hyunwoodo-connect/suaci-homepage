import { describe, expect, it } from "vitest";

import { isOut, mirror, occupancy, readBoard } from "./board";
import { openBoard, pickBoards, POOL } from "./pool";
import { FLOORS } from "./rules";
import { movesLeft } from "./solver";
import { flailMedian, seeded } from "./testing/mine";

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

  it("모든 판이 풀리고, 최소 수가 딱 그 층의 수다(뒤집은 판도)", () => {
    for (const [at, floor] of POOL.entries())
      for (const text of floor) {
        const board = readBoard(text);
        expect(occupancy(board), text).not.toBeNull();
        expect(isOut(board), text).toBe(false);
        expect(movesLeft(board), text).toBe(FLOORS[at].moves);
        expect(movesLeft(mirror(board)), text).toBe(FLOORS[at].moves);
      }
  });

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

  it("마구 밀어서는 좀처럼 안 풀린다 — 지하 2층은 300수, 1층은 500수를 넘긴다(가운데값)", () => {
    const random = seeded(2026),
      median = (text: string, cap: number) => flailMedian(readBoard(text), random, 41, cap);
    for (const text of POOL[1]) expect(median(text, 320), text).toBeGreaterThan(300);
    for (const text of POOL[2]) expect(median(text, 520), text).toBeGreaterThan(500);
  });
});

describe("판 고르기", () => {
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

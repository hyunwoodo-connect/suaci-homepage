import { describe, expect, it } from "vitest";

import { MINE, readBoard } from "./board";
import { cellOf, heightAt, middleOf, PILLAR_TOP, ROOF, spotOf, stanceOf, swipeOf } from "./grid";

// 내 차(2열 4~5행) 앞 3행에 가로 차, 그 왼쪽에 기둥
const BOARD = readBoard("y242 x312 p03"),
  across = BOARD.cars[1],
  mine = BOARD.cars[MINE];

describe("칸과 무대", () => {
  it("주차장의 가운데가 원점이고, 오가도 같은 자리다", () => {
    expect(spotOf({ x: 3, y: 3 })).toEqual({ x: 0, z: 0 });
    expect(cellOf(spotOf({ x: 1.25, y: 4.5 }))).toEqual({ x: 1.25, y: 4.5 });
  });

  it("차의 한가운데", () => {
    expect(middleOf(across, 1)).toEqual({ x: -1, z: 0.5 });
    expect(middleOf(mine, 4)).toEqual({ x: -0.5, z: 2 });
  });
});

describe("손짓 읽기", () => {
  it("차가 가는 쪽으로 쓸면 그쪽으로 민 것이다", () => {
    expect(swipeOf(across, 0.5, 0.1)).toBe(1);
    expect(swipeOf(across, -0.5, 0.1)).toBe(-1);
    expect(swipeOf(mine, 0.1, -0.6)).toBe(-1);
  });

  it("조금 쓸었거나 옆으로 쓸었으면 민 것이 아니다", () => {
    expect(swipeOf(across, 0.1, 0)).toBeNull();
    expect(swipeOf(across, 0.4, 0.9)).toBeNull();
    expect(swipeOf(mine, 0.8, 0.2)).toBeNull();
  });
});

describe("밀려고 서는 자리", () => {
  it("미는 쪽의 반대편 끝에 서서 미는 쪽을 본다", () => {
    const right = stanceOf(BOARD, { car: 1, toward: 1 }),
      up = stanceOf(BOARD, { car: MINE, toward: -1 });
    expect(right.x).toBeLessThan(middleOf(across, 1).x);
    expect(right.facing).toBeCloseTo(Math.PI / 2);
    expect(up.z).toBeGreaterThan(middleOf(mine, 4).z);
    expect(up.facing).toBeCloseTo(Math.PI);
    // 주차장 밖의 바닥
    expect(up.y).toBe(0);
  });

  it("설 자리에 기둥이나 차가 있으면 그 위에 올라선다", () => {
    expect(stanceOf(BOARD, { car: 1, toward: 1 }).y).toBe(PILLAR_TOP);
    expect(heightAt(BOARD, { x: 2.5, y: 4.2 })).toBe(ROOF);
    expect(heightAt(BOARD, { x: 5.5, y: 0.5 })).toBe(0);
  });
});

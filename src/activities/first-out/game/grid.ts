import type { Board, Car, Cell } from "./board";
import { EMPTY, occupancy, PILLAR, SIZE } from "./board";
import type { Shove } from "./round";

// 칸과 무대 사이: 칸 하나가 1m 다. 주차장의 가운데가 무대의 원점이고, 출구(0행)는 -z 쪽(화면 위)이다.
// 손짓 읽기도 여기 있다 — 그림과 떨어진 순수 함수

/** 무대의 자리(m) */
export interface Spot {
  x: number;
  z: number;
}

/** 주차장의 반 너비(m) */
export const HALF = SIZE / 2;
/** 차 지붕의 높이 · 기둥의 높이(m) — 아바타가 그 위에 올라서기도 한다 */
export const ROOF = 0.78,
  PILLAR_TOP = 1.05;
/** 차를 이만큼(칸) 넘게 쓸어야 민 것으로 친다 */
export const SWIPE_MIN = 0.28;
/** 아바타가 차 끝에서 이만큼(칸) 떨어져 서서 민다 */
export const STAND_OFF = 0.7;

/** 칸의 자리(소수) → 무대의 자리 */
export function spotOf(cell: Cell): Spot {
  return { x: cell.x - HALF, z: cell.y - HALF };
}

/** 무대의 자리 → 칸의 자리(소수) */
export function cellOf(spot: Spot): Cell {
  return { x: spot.x + HALF, y: spot.z + HALF };
}

/** 머리가 along 칸에 있을 때 차의 한가운데(무대의 자리) */
export function middleOf(car: Car, along: number): Spot {
  const centre = along + car.length / 2,
    across = car.lane + 0.5;
  return car.axis === "x" ? spotOf({ x: centre, y: across }) : spotOf({ x: across, y: centre });
}

/**
 * 손가락이 차 위에서 (dx, dz)m 만큼 쓸었다 — 어느 쪽으로 민 것인가. 차가 가는 쪽으로 SWIPE_MIN 을 넘겨야 하고,
 * 옆으로 더 많이 쓸었으면 민 것이 아니다(null)
 */
export function swipeOf(car: Car, dx: number, dz: number): -1 | 1 | null {
  const along = car.axis === "x" ? dx : dz,
    across = car.axis === "x" ? dz : dx;
  if (Math.abs(along) < SWIPE_MIN || Math.abs(across) > Math.abs(along)) return null;
  return along < 0 ? -1 : 1;
}

/** 아바타가 이 차를 밀려고 서는 자리와 그 높이, 바라보는 쪽(라디안 — 0 이 +z) */
export interface Stance {
  x: number;
  y: number;
  z: number;
  facing: number;
}

/** 밀 차의 뒤(미는 쪽의 반대편 끝)에 선다. 거기 다른 차나 기둥이 있으면 그 위에 올라선다 */
export function stanceOf(board: Board, shove: Shove): Stance {
  const car = board.cars[shove.car],
    behind = shove.toward > 0 ? car.at - STAND_OFF : car.at + car.length + STAND_OFF,
    across = car.lane + 0.5,
    cell = car.axis === "x" ? { x: behind, y: across } : { x: across, y: behind },
    spot = spotOf(cell),
    turn = shove.toward > 0 ? 0 : Math.PI,
    facing = car.axis === "x" ? turn + Math.PI / 2 : turn;
  return { x: spot.x, y: heightAt(board, cell), z: spot.z, facing };
}

/** 그 칸에 올라서면 발이 닿는 높이: 빈 바닥 0, 차 지붕, 기둥 위 */
export function heightAt(board: Board, cell: Cell): number {
  const x = Math.floor(cell.x),
    y = Math.floor(cell.y),
    isInside = x >= 0 && x < SIZE && y >= 0 && y < SIZE,
    grid = isInside ? occupancy(board) : null;
  if (!grid) return 0;
  const what = grid[y * SIZE + x];
  if (what === EMPTY) return 0;
  return what === PILLAR ? PILLAR_TOP : ROOF;
}

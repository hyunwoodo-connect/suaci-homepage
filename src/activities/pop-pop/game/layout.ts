import type { Spot } from "./sheets";
import { COLS, ROWS } from "./sheets";

// 자리 셈. 뽁뽁이는 비스듬히 세운 골판지 위에 깔려 있다(먼 쪽이 들려서 카메라를 마주 본다).
// 세로 화면에서는 아바타가 판 뒤에 앉고, 가로 화면에서는 판 속을 돌려 눕히고 아바타가 왼쪽 옆에 앉는다

/** 한 칸의 크기(m) */
export const CELL = 0.11;
/** 방울의 반지름·높이(m) */
export const DOME_RADIUS = CELL * 0.43,
  DOME_HEIGHT = CELL * 0.34;
/** 판(비닐)의 윗면 높이(m, 골판지 위) */
export const FILM_Y = 0.012;
/** 골판지가 기운 각(rad) */
const TILT_TALL = 0.6,
  TILT_WIDE = 0.26;

/** 화면 모양에 따른 배치(m, rad) */
export interface Plan {
  /** 골판지의 가운데·기운 각과, 그 위의 판을 돌린 각 */
  board: { x: number; y: number; z: number; tilt: number };
  matTurn: number;
  /** 골판지의 크기 */
  slab: { wide: number; deep: number };
  /** 아바타가 앉는 자리·몸을 돌린 각·다리를 벌린 각·카메라를 보려고 고개를 드는 만큼·바닥 아래로 내려앉은 만큼(m) */
  seat: { x: number; z: number; turn: number; spread: number; chin: number; sink: number };
  /** 택배 상자와 다 쓴 판 더미 */
  box: { x: number; z: number; turn: number };
  pile: { x: number; z: number };
}

/** 낮은 화면에서 아바타가 내려앉는 만큼(m) */
const SHORT_SINK = 0.32;
/** 골판지가 판보다 넓은 만큼(m) */
const SLAB_MARGIN = 0.035;

/** 화면 모양에 맞는 배치(isShort: 세로인데 키가 낮은 화면, isPc: 넓고 높은 화면) */
export function arrange(isWide: boolean, isShort: boolean, isPc = false): Plan {
  const across = (isWide ? ROWS : COLS) * CELL,
    depth = (isWide ? COLS : ROWS) * CELL,
    half = depth / 2 + SLAB_MARGIN,
    tilt = isWide ? TILT_WIDE : TILT_TALL;
  const x = isWide ? 0.22 : 0,
    z = 0.1,
    far = z - half * Math.cos(tilt);
  const board = { x, y: half * Math.sin(tilt) + 0.012, z, tilt },
    slab = { wide: across + SLAB_MARGIN * 2, deep: depth + SLAB_MARGIN * 2 };
  if (isWide) {
    const seatX = x - across / 2 - 0.4;
    return {
      board,
      matTurn: Math.PI / 2,
      slab,
      // PC: 판의 왼쪽 뒤로 물러앉는다 — 카메라에서 멀어져 머리가 화면을 덮지 않고 판이 주인공이 된다
      seat: isPc
        ? { x: seatX + 0.02, z: z + 0.12, turn: 0.55, spread: 0.16, chin: 0.2, sink: 0 }
        : { x: seatX, z: z + 0.42, turn: 0.7, spread: 0.16, chin: 0.42, sink: 0 },
      box: { x: x + 0.3, z: far - 0.3, turn: -0.25 },
      pile: { x: seatX + 0.05, z: far - 0.32 },
    };
  }
  return {
    board,
    matTurn: 0,
    slab,
    // 낮은 화면: 판을 키우려고 아바타는 판 뒤에서 얼굴만 내민다
    seat: { x: 0, z: far - 0.2, turn: 0, spread: 0.16, chin: 0, sink: isShort ? SHORT_SINK : 0 },
    box: { x: 0.37, z: far - 0.42, turn: -0.4 },
    pile: { x: -0.4, z: far - 0.42 },
  };
}

/** 칸 자리 → 판 안의 x */
export function xOf(u: number): number {
  return (u - COLS / 2) * CELL;
}

/** 칸 자리 → 판 안의 z */
export function zOf(v: number): number {
  return (v - ROWS / 2) * CELL;
}

/** 판 안의 자리(m) → 칸 자리 */
export function spotOf(x: number, z: number): Spot {
  return { u: x / CELL + COLS / 2, v: z / CELL + ROWS / 2 };
}

/** 칸 자리를 판 안의 점(m)으로 옮겨 out 에 적는다. raised: 비닐 위로 띄운 높이 */
export function layOn<T extends { set(x: number, y: number, z: number): T }>(
  out: T,
  spot: Spot,
  raised: number,
): T {
  const x = xOf(spot.u),
    y = FILM_Y + raised,
    z = zOf(spot.v);
  return out.set(x, y, z);
}

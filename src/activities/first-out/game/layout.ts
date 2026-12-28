import { SIZE } from "./board";

// 화면 크기에서 주차장이 놓일 자리. 세운 폰·작은 폰·눕힌 폰 어디서도 잘리지 않게 한 곳에서 정한다

/** 주차장이 놓인 자리(px): 칸의 크기와 왼쪽 위 모서리 */
export interface Layout {
  cell: number;
  left: number;
  top: number;
}

/** 위 판(시계)·단추 아래로 비우는 높이 */
const TOP_BAR = 64;
/** 출구가 차지하는 높이(칸) · 그 위로 나가는 쪽 화살표가 차지하는 높이(칸) — 눕힌 폰에서도 화살표가 위 판에 가리지 않게 같이 비운다 */
export const GATE_CELLS = 0.7,
  ARROW_CELLS = 0.38;
/** 옆·아래 여백 */
const SIDE = 14,
  BOTTOM = 14;
/** 세운 폰에서 주차장을 남는 자리의 이만큼 아래에 둔다 — 엄지가 닿는 쪽 */
const THUMB_BIAS = 0.62;
/** 칸이 이보다 커지지 않는다(넓은 화면) */
const CELL_MAX = 84;

/** 화면 크기 → 주차장의 자리 */
export function layoutOf(width: number, height: number): Layout {
  const wide = width - SIDE * 2,
    tall = height - TOP_BAR - BOTTOM,
    rows = SIZE + GATE_CELLS + ARROW_CELLS;
  const byWidth = wide / SIZE,
    byHeight = tall / rows;
  const cell = Math.min(byWidth, byHeight, CELL_MAX),
    spare = tall - cell * rows,
    gate = cell * (GATE_CELLS + ARROW_CELLS);
  return {
    cell,
    left: (width - cell * SIZE) / 2,
    top: TOP_BAR + gate + spare * THUMB_BIAS,
  };
}

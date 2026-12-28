import type { Point } from "./path";
import { FIELD, MARGIN } from "./tapes";

// 상자 윗면의 자리(상자 칸) ↔ 무대의 자리(m). 상자는 무대 한가운데에 놓이고, 칸의 x 는 무대의 +x, 칸의 y 는 우리 쪽(+z)이다

/** 상자 한 변(상자 칸) */
export const BOX = FIELD + MARGIN * 2;
/** 상자의 한 변 · 높이(m) */
export const BOX_SIZE = 0.4,
  BOX_HEIGHT = 0.26;
/** 상자 칸 하나의 길이(m) */
export const UNIT = BOX_SIZE / BOX;
/** 테이프가 놓이는 높이(m) — 뚜껑 바로 위 */
export const TOP_Y = BOX_HEIGHT + 0.008;

/** 테이프 칸의 점 → 무대의 x·z(m) */
export function toWorld(spot: Point): { x: number; z: number } {
  const half = BOX / 2;
  return { x: (spot.x + MARGIN - half) * UNIT, z: (spot.y + MARGIN - half) * UNIT };
}

/** 무대의 x·z(m) → 테이프 칸의 점 */
export function toField(x: number, z: number): Point {
  const half = BOX / 2;
  return { x: x / UNIT + half - MARGIN, y: z / UNIT + half - MARGIN };
}

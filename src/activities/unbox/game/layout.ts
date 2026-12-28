import type { Point } from "./path";
import { FIELD, GOAL, MARGIN } from "./tapes";

// 화면에 상자와 '뜯은 것 줄'을 놓는 자리. 세운 폰은 상자 아래에 줄을, 눕힌 폰은 상자 오른쪽에 줄을 세운다

/** 상자 한 변(상자 칸의 단위) */
export const BOX = FIELD + MARGIN * 2;
/** 위쪽에 비워 두는 높이(px) — 나가기·소리 단추와 시계 판의 자리 */
const TOP = 64;
/** 세운 폰에서 상자 아래에 비워 두는 높이(px) — 뜯은 것 줄과 조작 안내의 자리 */
const UNDER = 132;
/** 상자의 가장 큰 한 변(px) · 화면 옆과의 틈(px) */
const BOX_MAX = 430,
  SIDE = 14;
/** 뜯은 것 줄의 한 칸(px) */
const SLOT = 26;
/** 이보다 낮은 화면은 눕힌 폰으로 본다(px) */
const LOW = 520;

/** 화면에 놓인 자리 */
export interface Layout {
  /** 상자 칸 하나가 몇 px 인가 */
  scale: number;
  /** 상자의 왼쪽 위(px) */
  boxX: number;
  boxY: number;
  /** 상자의 한 변(px) */
  size: number;
  /** 뜯은 것 줄: 첫 칸의 가운데(px)와 다음 칸까지의 걸음 */
  slotX: number;
  slotY: number;
  slotDx: number;
  slotDy: number;
  /** 눕힌 폰인가 */
  isLow: boolean;
}

/** 화면 크기(px)에 맞춰 자리를 잡는다 */
export function layOut(width: number, height: number): Layout {
  const isLow = height < LOW && width > height,
    span = SLOT * (GOAL - 1);
  if (isLow) {
    const room = height - TOP - 12,
      size = Math.min(room, BOX_MAX),
      boxX = (width - size) / 2,
      boxY = TOP + (room - size) / 2;
    return {
      scale: size / BOX,
      boxX,
      boxY,
      size,
      slotX: boxX + size + 30,
      slotY: boxY + (size - span) / 2,
      slotDx: 0,
      slotDy: SLOT,
      isLow,
    };
  }
  const wide = width - SIDE * 2,
    tall = height - TOP - UNDER,
    fit = Math.min(wide, tall),
    size = Math.min(fit, BOX_MAX),
    spare = tall - size,
    // 남는 높이는 위에 더 둔다 — 상자가 엄지 쪽으로 내려온다
    boxY = TOP + spare * 0.6;
  return {
    scale: size / BOX,
    boxX: (width - size) / 2,
    boxY,
    size,
    slotX: (width - span) / 2,
    slotY: boxY + size + 26,
    slotDx: SLOT,
    slotDy: 0,
    isLow,
  };
}

/** 테이프 칸의 점을 화면의 점(px)으로 */
export function toScreen(layout: Layout, spot: Point): Point {
  const { scale, boxX, boxY } = layout;
  return { x: boxX + (MARGIN + spot.x) * scale, y: boxY + (MARGIN + spot.y) * scale };
}

/** 뜯은 것 줄의 index 번째 칸의 가운데(px) */
export function slotAt(layout: Layout, index: number): Point {
  const { slotX, slotY, slotDx, slotDy } = layout;
  return { x: slotX + slotDx * index, y: slotY + slotDy * index };
}

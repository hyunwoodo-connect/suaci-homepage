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
/** 세운 폰에서 조작 안내의 윗자리(화면 아래에서, px) */
const TIP_TOP = 92;
/** 눕힌 폰에서 한마디와 상자·화면 가장자리 사이의 틈(px) */
const WORD_GAP = 12;
/** 손짓 시연의 손 그림의 키(상자 칸의 단위) */
export const HAND = 40;
/** 공용 끝 화면의 글 뭉치: 한가운데의 높이(화면 높이의 비율) · 가운데에서 위아래로 차지하는 높이(px, 세운 폰 · 눕힌 폰) */
const ENDING_MIDDLE = 0.46,
  ENDING_HALF = 90,
  ENDING_HALF_LOW = 105;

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

/** 한마디(말풍선)가 뜨는 자리: 가운데(px)와 넘지 않을 폭(px) */
export interface WordSpot {
  x: number;
  y: number;
  maxWidth: number;
}

/** 한마디의 자리. 세운 폰은 상자 바로 위, 눕힌 폰은 상자 왼쪽 빈 데 — 어디서든 테이프를 덮지 않는다 */
export function wordAt(layout: Layout, width: number): WordSpot {
  const { boxX, boxY, size, isLow } = layout;
  if (isLow) return { x: boxX / 2, y: boxY + size * 0.3, maxWidth: boxX - WORD_GAP * 2 };
  const above = boxY - 26,
    highest = TOP + 22,
    y = Math.max(highest, above);
  return { x: boxX + size / 2, y, maxWidth: width - SIDE * 2 };
}

/** 손짓 시연의 손끝이 움직이는 높이(px): 세운 폰은 상자 아래(뜯은 것 줄과 조작 안내 사이), 눕힌 폰은 상자 안 아래쪽.
 * height 는 화면의 높이 — 줄과 조작 안내 사이에 손이 설 틈이 없는 낮은 폰도 눕힌 폰처럼 상자 안 아래쪽에 둔다 */
export function demoHandY(layout: Layout, height: number): number {
  const { boxY, size, scale, slotY, isLow } = layout,
    tall = HAND * scale;
  const inside = boxY + size - tall - 16 * scale,
    under = slotY + 26,
    aboveTip = height - TIP_TOP - tall - 8;
  return isLow || under > aboveTip ? inside : under;
}

/** 끝 화면에 늘어선 물건 하나: 가운데(px)와 크기(반지름 px) */
export interface Shelved {
  x: number;
  y: number;
  radius: number;
}

/** 끝 화면에서 index 번째 물건이 놓이는 자리 — 끝 화면의 글(한 줄·기록)을 가리지 않는다.
 * 세운 폰은 글 위에 두 줄, 눕힌 폰은 글 아래에 한 줄 */
export function shelfAt(layout: Layout, width: number, height: number, index: number): Shelved {
  const middle = height * ENDING_MIDDLE;
  if (layout.isLow) {
    const under = middle + ENDING_HALF_LOW,
      room = height - under,
      gap = 44,
      first = (width - gap * (GOAL - 1)) / 2;
    return { x: first + gap * index, y: under + room / 2, radius: 15 };
  }
  const perRow = GOAL / 2,
    floor = middle - ENDING_HALF,
    room = floor - TOP - 12,
    fit = room / 6.6,
    radius = Math.min(20, fit),
    gap = radius * 3,
    column = index % perRow,
    row = (index - column) / perRow,
    first = (width - gap * (perRow - 1)) / 2,
    // 글 바로 위에 붙여 놓는다 — 물건과 기록이 한 덩어리로 보인다
    top = floor - 14 - radius * 1.2 - gap;
  return { x: first + gap * column, y: top + gap * row, radius };
}

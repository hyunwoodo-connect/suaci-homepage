// 하늘의 자리(별자리 단위)와 화면의 자리(px) 사이. 별자리 단위 1 은 긋는 자리의 짧은 변 —
// 판정은 모두 이 단위로 해서, 화면이 크든 작든 별의 크기와 손가락의 여유가 같은 비율이다

/** 한 점 */
export interface Point {
  x: number;
  y: number;
}

/** 긋는 자리의 크기(별자리 단위). 왼쪽 위가 (0, 0), y 는 아래로 */
export interface Arena {
  w: number;
  h: number;
}

/** 긋는 자리가 화면의 어디에 얼마나 크게 놓이나 */
export interface Fit {
  arena: Arena;
  /** 별자리 단위 1 의 길이(px) */
  unit: number;
  left: number;
  top: number;
}

/** 긋는 자리가 화면에서 차지하는 띠: 위는 HUD 아래부터, 아래는 앉은 사람의 머리 위까지(엄지가 닿는 가운데~아래) */
const TOP_RATIO = 0.14,
  TOP_MIN = 112,
  BOTTOM_RATIO = 0.7,
  SIDE_RATIO = 0.08;
/** 누운 화면은 위가 좁다 — 다 그린 별자리는 옆으로 비켜 모이므로 HUD 바로 아래부터 쓴다 */
const WIDE_TOP = 76;
/** 키 작은 화면(px 미만)은 아바타의 머리가 더 높이 올라온다 — 하늘의 아래 끝을 조금 올린다 */
const SHORT_HEIGHT = 740,
  SHORT_BOTTOM_RATIO = 0.65;
/** 긋는 자리는 짧은 변의 이 배까지만 길어진다 — 눕힌 폰에서 별이 양 끝으로 흩어지지 않게 */
const LONGEST = { w: 1.8, h: 1.3 };

/** 세로 화면의 본보기 자리(390×844 에서 나오는 값) — 판정 테스트와 손 모형이 쓴다 */
export const PHONE_ARENA: Arena = { w: 1, h: 1.3 };

/** 화면 크기에 맞춰 긋는 자리를 잡는다 */
export function fitSky(width: number, height: number): Fit {
  const side = width * SIDE_RATIO,
    isWide = width > height,
    high = height * TOP_RATIO,
    upright = Math.max(TOP_MIN, high),
    top = isWide ? WIDE_TOP : upright,
    isShort = !isWide && height < SHORT_HEIGHT,
    low = isShort ? SHORT_BOTTOM_RATIO : BOTTOM_RATIO,
    bottom = height * low;
  const spanW = width - side * 2,
    spanH = bottom - top,
    roomW = Math.max(1, spanW),
    roomH = Math.max(1, spanH);
  const unit = Math.min(roomW, roomH);
  const wide = roomW / unit,
    tall = roomH / unit,
    w = Math.min(wide, LONGEST.w),
    h = Math.min(tall, LONGEST.h);
  const spareW = roomW - w * unit,
    spareH = roomH - h * unit;
  return { arena: { w, h }, unit, left: side + spareW / 2, top: top + spareH / 2 };
}

/** 하늘의 자리 → 화면의 자리(px) */
export function toScreen(fit: Fit, at: Point): Point {
  return { x: fit.left + at.x * fit.unit, y: fit.top + at.y * fit.unit };
}

/** 화면의 자리(px) → 하늘의 자리 */
export function toSky(fit: Fit, x: number, y: number): Point {
  return { x: (x - fit.left) / fit.unit, y: (y - fit.top) / fit.unit };
}

/** 두 점 사이의 거리 */
export function gap(a: Point, b: Point): number {
  const dx = a.x - b.x,
    dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** 점에서 선분까지의 거리 */
export function gapToLine(at: Point, from: Point, to: Point): number {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = dx * dx + dy * dy;
  if (length === 0) return gap(at, from);
  const along = ((at.x - from.x) * dx + (at.y - from.y) * dy) / length,
    ahead = Math.max(0, along),
    t = Math.min(1, ahead),
    offX = at.x - from.x - dx * t,
    offY = at.y - from.y - dy * t;
  return Math.hypot(offX, offY);
}

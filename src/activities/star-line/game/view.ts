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

/** 긋는 자리가 화면에서 차지하는 띠: 위는 HUD 아래부터, 아래는 돗자리에 앉은 사람의 머리 위까지 — 별과 사람이 자리를 나눠 쓴다 */
const TOP_RATIO = 0.14,
  TOP_MIN = 112,
  BOTTOM_RATIO = 0.6,
  SIDE_RATIO = 0.08;
/** 누운 화면: 사람은 왼쪽 아래에 앉고 별은 그 오른쪽에 뜬다. 위는 HUD 바로 아래부터(PC 는 HUD 가 커서 더 아래), 아래는 난간 위까지 쓴다 */
const WIDE_TOP = 62,
  PC_TOP = 104,
  WIDE_LEFT_RATIO = 0.37,
  WIDE_RIGHT_RATIO = 0.04,
  WIDE_BOTTOM = 16;
/** 별은 난간 윗선에서 이만큼(px)은 위에 뜬다 */
const RAIL_CLEAR = 6;
/** 긋는 자리는 짧은 변의 이 배까지만 길어진다 — 눕힌 폰에서 별이 양 끝으로 흩어지지 않게 */
const LONGEST = { w: 1.8, h: 1.3 };

/** 세로 화면의 본보기 자리(390×844 에서 나오는 값) — 판정 테스트와 손 모형이 쓴다 */
export const PHONE_ARENA: Arena = { w: 1, h: 1.18 };

/** 화면 크기에 맞춰 긋는 자리를 잡는다. rail: 난간 윗선의 화면 높이(px) — 긋는 자리는 그 위의 하늘에만 놓인다 · isPc: PC 화면인가 */
export function fitSky(width: number, height: number, rail = height, isPc = false): Fit {
  const isWide = width > height,
    edge = width * SIDE_RATIO,
    side = isWide ? width * WIDE_LEFT_RATIO : edge,
    far = isWide ? width * WIDE_RIGHT_RATIO : edge,
    high = height * TOP_RATIO,
    upright = Math.max(TOP_MIN, high),
    below = isPc ? PC_TOP : WIDE_TOP,
    top = isWide ? below : upright,
    low = isWide ? height - WIDE_BOTTOM : height * BOTTOM_RATIO,
    sill = rail - RAIL_CLEAR,
    bottom = Math.min(low, sill);
  const spanW = width - side - far,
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

import { INK, LIME } from "@/lib/game-kit/theme";

import type { Point, Sky } from "./sky";
import type { View } from "./view";
import { toScreen } from "./view";

// 그리기. 도형과 두 색(밤하늘 = 짙은 초록, 별과 선 = 라임)만 쓴다. 흐린 것은 라임을 옅게 얹은 것이다

const TAU = Math.PI * 2;
/** 별의 반지름(px): 보통 · 지나온 별 */
const STAR = 7,
  STAR_ON = 9.5;
/** 선의 굵기(px): 아직 안 그은 선 · 그은 선 */
const FAINT = 2.5,
  BOLD = 6;
/** 안 그은 선·먼 별의 옅기 */
const FAINT_ALPHA = 0.34;
/** 일방통행 화살촉의 옅기, 앞뒤 길이·옆 너비(px) */
const ARROW_ALPHA = 0.92,
  ARROW_LONG = 6,
  ARROW_WIDE = 8;
/** 시연하는 손이 기운 각(라디안) — 손끝이 왼쪽 위를 짚는다 */
const FINGER_TILT = -0.4;
/** 시연하는 손의 조각(손끝이 0,0): 손바닥 · 엄지 · 검지 — 각각 x, y, 너비, 높이, 모서리 */
const HAND: readonly (readonly [number, number, number, number, number])[] = [
  [-12, 40, 46, 42, 15],
  [-27, 44, 20, 30, 10],
  [-10, -5, 20, 62, 10],
];

/** 배경의 잔별 하나(화면 크기에 대한 비율 자리, 크기 px, 옅기) */
export interface Dust {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

/** 별자리를 어떻게 보일까 */
export interface SkyLook {
  /** 선마다 그었나 */
  taken: readonly boolean[];
  /** 지나온 별 */
  trail: readonly number[];
  /** 고리로 알려 줄 별(시작 별) */
  ringed: readonly number[];
  /** 고리가 숨 쉬는 박자(0..1 되풀이) */
  beat: number;
  /** 전체의 옅기(0..1) */
  alpha: number;
  /** 그은 선이 아래로 떨어진 만큼(px) — 틀렸을 때 */
  drop: number;
}

/** 배경의 잔별을 뿌린다 */
export function scatterDust(count: number): Dust[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: 0.6 + Math.random() * 1.1,
    alpha: 0.12 + Math.random() * 0.3,
  }));
}

/** 밤하늘과 잔별 */
export function paintNight(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dust: readonly Dust[],
) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = LIME;
  for (const speck of dust) {
    const x = speck.x * width,
      y = speck.y * height;
    ctx.globalAlpha = speck.alpha;
    ctx.beginPath();
    ctx.arc(x, y, speck.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** 별자리 하나: 옅은 선(그을 것) → 굵은 선(그은 것) → 별 */
export function paintSky(ctx: CanvasRenderingContext2D, view: View, sky: Sky, look: SkyLook) {
  const spots = sky.stars.map((star) => toScreen(view, star));
  ctx.strokeStyle = LIME;
  ctx.fillStyle = LIME;
  ctx.lineCap = "round";
  sky.lines.forEach(([a, b], index) => {
    const isTaken = look.taken[index],
      shade = isTaken ? 1 : FAINT_ALPHA,
      fall = isTaken ? look.drop : 0;
    ctx.globalAlpha = look.alpha * shade;
    ctx.lineWidth = isTaken ? BOLD : FAINT;
    strokeLine(ctx, spots[a], spots[b], fall);
    if (!sky.oneWay[index]) return;
    // 일방통행: 선 가운데에 갈 수 있는 쪽을 가리키는 화살촉. 옅은 선 위에서도 또렷하게
    ctx.globalAlpha = look.alpha * ARROW_ALPHA;
    strokeArrow(ctx, spots[a], spots[b], fall);
  });
  spots.forEach((spot, star) => {
    const isOn = look.trail.includes(star),
      radius = isOn ? STAR_ON : STAR;
    ctx.globalAlpha = look.alpha;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, radius, 0, TAU);
    ctx.fill();
    if (!look.ringed.includes(star)) return;
    const turn = look.beat * TAU,
      swell = Math.sin(turn) * 0.5 + 0.5,
      ring = 15 + swell * 7;
    ctx.globalAlpha = look.alpha * (0.95 - swell * 0.45);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, ring, 0, TAU);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

/** 지금 별에서 손가락까지 늘어난 선 */
export function paintRubber(ctx: CanvasRenderingContext2D, from: Point, to: Point) {
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = BOLD;
  strokeLine(ctx, from, to, 0);
  ctx.globalAlpha = 1;
}

/** 시연하는 손(검지를 편 손 모양 — 손끝이 at). press: 누른 정도(0..1), alpha: 옅기. 누르면 손끝에 고리가 조여 든다 */
export function paintFinger(
  ctx: CanvasRenderingContext2D,
  at: Point,
  press: number,
  alpha: number,
) {
  const ring = 22 - press * 8,
    size = 1 - press * 0.08;
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 3;
  ctx.globalAlpha = alpha * (0.35 + press * 0.55);
  ctx.beginPath();
  ctx.arc(at.x, at.y, ring, 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(FINGER_TILT);
  ctx.scale(size, size);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = LIME;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  // 손바닥 → 엄지 → 검지 순서로 겹쳐 그린다(검지가 맨 위)
  for (const [x, y, wide, tall, round] of HAND) {
    ctx.beginPath();
    ctx.roundRect(x, y, wide, tall, round);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** 틀린 자리: 그 별에 큰 가위표와 퍼지는 고리. along: 틀린 뒤 흐른 정도(0..1) */
export function paintCross(ctx: CanvasRenderingContext2D, at: Point, along: number) {
  const arm = 17,
    left = at.x - arm,
    right = at.x + arm,
    top = at.y - arm,
    bottom = at.y + arm,
    ring = 24 + along * 16;
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineWidth = 6;
  ctx.globalAlpha = 1 - along;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, bottom);
  ctx.moveTo(right, top);
  ctx.lineTo(left, bottom);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(at.x, at.y, ring, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** 막혔을 때: 못 그은 선들이 깜빡인다 — 무엇을 남기고 갇혔는지 보이게. along: 틀린 뒤 흐른 정도(0..1) */
export function paintLeft(
  ctx: CanvasRenderingContext2D,
  view: View,
  sky: Sky,
  taken: readonly boolean[],
  along: number,
) {
  const spots = sky.stars.map((star) => toScreen(view, star)),
    turn = along * TAU * 2,
    wave = Math.sin(turn),
    blink = Math.abs(wave);
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineWidth = 4;
  ctx.globalAlpha = (1 - along) * (0.3 + blink * 0.6);
  sky.lines.forEach(([a, b], index) => {
    if (!taken[index]) strokeLine(ctx, spots[a], spots[b], 0);
  });
  ctx.globalAlpha = 1;
}

/** 길을 짚어 줄 때: 다음에 그을 선이 밝게 숨 쉬고, 갈 별에 고리가 뜬다. beat: 박자(0..1 되풀이) */
export function paintGuide(ctx: CanvasRenderingContext2D, from: Point, to: Point, beat: number) {
  const turn = beat * TAU,
    swell = Math.sin(turn) * 0.5 + 0.5;
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineWidth = 4.5;
  ctx.globalAlpha = 0.5 + swell * 0.4;
  strokeLine(ctx, from, to, 0);
  ctx.lineWidth = 3;
  ctx.beginPath();
  const ring = 15 + swell * 5;
  ctx.arc(to.x, to.y, ring, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** 별이 아닌 데를 눌렀을 때: 그 자리에 작은 물결. along: 누른 뒤 흐른 정도(0..1) */
export function paintRipple(ctx: CanvasRenderingContext2D, at: Point, along: number) {
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = (1 - along) * 0.6;
  ctx.beginPath();
  const radius = 7 + along * 19;
  ctx.arc(at.x, at.y, radius, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** 끝: 별똥별이 지나간다(along 0..1) */
export function paintStreak(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  along: number,
) {
  if (along <= 0 || along >= 1) return;
  const headX = width * (0.92 - along * 0.8),
    headY = height * (0.12 + along * 0.3),
    tail = 90,
    from = { x: headX + tail, y: headY - tail * 0.38 },
    to = { x: headX, y: headY },
    arc = along * Math.PI;
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.globalAlpha = Math.sin(arc);
  strokeLine(ctx, from, to, 0);
  ctx.globalAlpha = 1;
}

/** 끝: 아래에서 돗자리가 올라오고 그 위에 사람이 눕는다(rise 0..1) */
export function paintBed(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rise: number,
) {
  if (rise <= 0) return;
  const wide = width * 0.72,
    mat = Math.min(wide, 300),
    left = (width - mat) / 2,
    top = height - 96 * rise,
    headX = left + mat * 0.2,
    headY = top + 30,
    body = mat * 0.5,
    bodyLeft = left + mat * 0.3,
    bodyTop = top + 17;
  ctx.globalAlpha = 1;
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.roundRect(left, top, mat, 120, 14);
  ctx.fill();
  // 누운 사람: 머리(동그라미)와 몸(둥근 막대)
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(headX, headY, 15, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(bodyLeft, bodyTop, body, 26, 13);
  ctx.fill();
}

/* ─── 내부 ─────────────────────────── */

// from→to 의 가운데에 to 쪽을 가리키는 화살촉
function strokeArrow(ctx: CanvasRenderingContext2D, from: Point, to: Point, fall: number) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy) || 1,
    ux = dx / length,
    uy = dy / length,
    midX = (from.x + to.x) / 2,
    midY = (from.y + to.y) / 2 + fall,
    backX = midX - ux * ARROW_LONG,
    backY = midY - uy * ARROW_LONG,
    tipX = midX + ux * ARROW_LONG,
    tipY = midY + uy * ARROW_LONG,
    sideX = uy * ARROW_WIDE,
    sideY = ux * ARROW_WIDE,
    leftX = backX - sideX,
    leftY = backY + sideY,
    rightX = backX + sideX,
    rightY = backY - sideY;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(leftX, leftY);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(rightX, rightY);
  ctx.stroke();
}

function strokeLine(ctx: CanvasRenderingContext2D, from: Point, to: Point, fall: number) {
  const fromY = from.y + fall,
    toY = to.y + fall;
  ctx.beginPath();
  ctx.moveTo(from.x, fromY);
  ctx.lineTo(to.x, toY);
  ctx.stroke();
}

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

/** 시연하는 손가락(동그라미). press: 누른 정도(0..1) */
export function paintGhost(ctx: CanvasRenderingContext2D, at: Point, press: number) {
  const radius = 26 - press * 6;
  ctx.fillStyle = LIME;
  ctx.strokeStyle = LIME;
  ctx.globalAlpha = 0.22 + press * 0.2;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** 틀린 자리: 그 별에 가위표 */
export function paintCross(ctx: CanvasRenderingContext2D, at: Point, alpha: number) {
  const arm = 13,
    left = at.x - arm,
    right = at.x + arm,
    top = at.y - arm,
    bottom = at.y + arm;
  ctx.strokeStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, bottom);
  ctx.moveTo(right, top);
  ctx.lineTo(left, bottom);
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

function strokeLine(ctx: CanvasRenderingContext2D, from: Point, to: Point, fall: number) {
  const fromY = from.y + fall,
    toY = to.y + fall;
  ctx.beginPath();
  ctx.moveTo(from.x, fromY);
  ctx.lineTo(to.x, toY);
  ctx.stroke();
}

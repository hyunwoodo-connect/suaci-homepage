import { INK, LIME } from "@/lib/game-kit/theme";

import type { SockKind } from "./kinds";
import type { Box } from "./layout";

// 도형으로 그리는 양말·카드·서랍·고양이(그림 에셋이 오기 전의 모습). 색은 사이트의 두 색뿐이다.
// 양말은 한 변이 1 인 칸 안에 그린다 — 그리기 전에 자리와 크기를 옮겨 두면 좌표가 글자 그대로 읽힌다

const FULL_TURN = Math.PI * 2;

/** 양말 하나(box 안에). ink: 무늬의 색, paper: 양말 바탕의 색 */
export function paintSock(
  ctx: CanvasRenderingContext2D,
  kind: SockKind,
  box: Box,
  ink: string = INK,
  paper: string = LIME,
) {
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.w, box.h);
  traceSock(ctx);
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  PATTERNS[kind](ctx);
  ctx.restore();
  traceSock(ctx);
  ctx.lineWidth = 0.05;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}

/** 카드 한 장. turn 0 = 덮임(뒤집힌 양말), 1 = 열림. kind 가 없으면 덮인 면만 있다 */
export function paintCard(
  ctx: CanvasRenderingContext2D,
  box: Box,
  turn: number,
  kind: SockKind | null,
) {
  const isFace = turn >= 0.5 && kind !== null,
    angle = turn * Math.PI,
    facing = Math.cos(angle),
    squeeze = Math.abs(facing),
    width = Math.max(squeeze, 0.04),
    pad = box.w * 0.07,
    side = box.w - pad * 2,
    centerX = box.x + box.w / 2,
    centerY = box.y + box.h / 2;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(width, 1);
  ctx.beginPath();
  const half = side / 2,
    corner = side * 0.18;
  ctx.roundRect(-half, -half, side, side, corner);
  ctx.fillStyle = isFace ? LIME : INK;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const inset = side * 0.14,
    sockSide = side - inset * 2,
    sockBox: Box = { x: -sockSide / 2, y: -sockSide / 2, w: sockSide, h: sockSide };
  if (isFace && kind) paintSock(ctx, kind, sockBox);
  else paintInsideOut(ctx, sockBox);
  ctx.restore();
}

/** 다음에 누를 곳을 알려 주는 고리(pulse 0..1) */
export function paintHint(ctx: CanvasRenderingContext2D, box: Box, pulse: number) {
  const grow = box.w * 0.08 * pulse,
    radius = box.w * 0.5 + grow,
    centerX = box.x + box.w / 2,
    centerY = box.y + box.h / 2;
  ctx.save();
  ctx.globalAlpha = 1 - pulse * 0.7;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, FULL_TURN);
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** 서랍 통(짙은 초록 통에 칸마다 옅은 자국) */
export function paintDrawer(ctx: CanvasRenderingContext2D, box: Box, slots: readonly Box[]) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillStyle = LIME;
  ctx.globalAlpha = 0.16;
  for (const slot of slots) {
    const pad = slot.w * 0.12,
      side = slot.w - pad * 2,
      x = slot.x + pad,
      y = slot.y + pad;
    ctx.beginPath();
    ctx.roundRect(x, y, side, side, 5);
    ctx.fill();
  }
  ctx.restore();
}

/** 닫히는 서랍의 앞판(shut 0..1 만큼 위에서 덮는다)과 손잡이 */
export function paintDrawerFront(ctx: CanvasRenderingContext2D, box: Box, shut: number) {
  const height = box.h * shut,
    handleW = box.w * 0.24,
    handleX = box.x + box.w / 2 - handleW / 2,
    handleY = box.y + height - box.h / 2 - 3;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(box.x, box.y, box.w, height);
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.roundRect(handleX, handleY, handleW, 6, 3);
  ctx.fill();
  ctx.restore();
}

/** 고양이: 머리·귀·눈과, 놓친 수를 세는 점 셋. alert 0..1 이면 눈이 커지고 서랍 쪽으로 기운다 */
export function paintCat(
  ctx: CanvasRenderingContext2D,
  cat: { x: number; y: number; r: number },
  strikes: number,
  limit: number,
  alert: number,
) {
  const lean = -cat.r * 0.5 * alert,
    headX = cat.x + lean;
  ctx.save();
  ctx.translate(headX, cat.y);
  ctx.scale(cat.r, cat.r);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, FULL_TURN);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const outer = side * 0.95,
      tip = side * 0.8,
      inner = side * 0.2;
    ctx.moveTo(outer, -0.35);
    ctx.lineTo(tip, -1.45);
    ctx.lineTo(inner, -0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = LIME;
  const eye = 0.16 + alert * 0.12;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const eyeX = side * 0.4;
    ctx.arc(eyeX, -0.1, eye, 0, FULL_TURN);
    ctx.fill();
  }
  ctx.restore();
  paintStrikes(ctx, cat, strikes, limit);
}

/** 말 한 줄(짙은 초록 알약에 라임 글씨) — 가운데가 (x, y) */
export function paintWord(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  alpha: number,
  font: string,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 15px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + 28,
    left = x - width / 2,
    top = y - 16,
    baseline = y + 1;
  ctx.beginPath();
  ctx.roundRect(left, top, width, 32, 16);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillStyle = LIME;
  ctx.fillText(text, x, baseline);
  ctx.restore();
}

/* ─── 내부 ─────────────────────────── */

function traceSock(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0.26, 0.06);
  ctx.lineTo(0.62, 0.06);
  ctx.lineTo(0.62, 0.48);
  ctx.quadraticCurveTo(0.94, 0.56, 0.94, 0.76);
  ctx.quadraticCurveTo(0.94, 0.95, 0.7, 0.95);
  ctx.lineTo(0.46, 0.95);
  ctx.quadraticCurveTo(0.26, 0.95, 0.26, 0.72);
  ctx.closePath();
}

// 덮인 면: 뒤집힌 양말 — 무늬 없이 윤곽과 솔기 한 줄만
function paintInsideOut(ctx: CanvasRenderingContext2D, box: Box) {
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.w, box.h);
  traceSock(ctx);
  ctx.lineWidth = 0.05;
  ctx.lineJoin = "round";
  ctx.strokeStyle = LIME;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.26, 0.2);
  ctx.lineTo(0.62, 0.2);
  ctx.stroke();
  ctx.restore();
}

function paintStrikes(
  ctx: CanvasRenderingContext2D,
  cat: { x: number; y: number; r: number },
  strikes: number,
  limit: number,
) {
  const gap = cat.r * 0.62,
    dot = cat.r * 0.2,
    left = cat.x - (gap * (limit - 1)) / 2,
    y = cat.y + cat.r + dot * 2.2;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  for (let k = 0; k < limit; k += 1) {
    const x = left + gap * k;
    ctx.beginPath();
    ctx.arc(x, y, dot, 0, FULL_TURN);
    if (k < strikes) ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

type Pattern = (ctx: CanvasRenderingContext2D) => void;

function bands(ctx: CanvasRenderingContext2D, count: number, thick: number) {
  const step = 1 / count;
  for (let k = 0; k < count; k += 1) {
    const y = step * k + step * 0.25;
    ctx.fillRect(0, y, 1, thick);
  }
}

function grid(ctx: CanvasRenderingContext2D, step: number, radius: number, isHollow: boolean) {
  ctx.lineWidth = radius * 0.7;
  let row = 0;
  for (let y = step / 2; y < 1; y += step) {
    const shift = row % 2 === 0 ? 0 : step / 2;
    for (let x = shift; x < 1.1; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, FULL_TURN);
      if (isHollow) ctx.stroke();
      else ctx.fill();
    }
    row += 1;
  }
}

// lean: +1 이면 오른쪽 위로(/), -1 이면 오른쪽 아래로(\) 긋는다
function slashes(ctx: CanvasRenderingContext2D, lean: number) {
  ctx.lineWidth = 0.08;
  for (let start = -1; start < 2; start += 0.24) {
    const fromY = lean > 0 ? 1 : 0,
      toY = lean > 0 ? 0 : 1,
      toX = start + 1;
    ctx.beginPath();
    ctx.moveTo(start, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
  }
}

const PATTERNS: Record<SockKind, Pattern> = {
  solid: (ctx) => ctx.fillRect(0, 0, 1, 1),
  stripes: (ctx) => bands(ctx, 4, 0.13),
  dots: (ctx) => grid(ctx, 0.3, 0.085, false),
  check: (ctx) => {
    const step = 0.18;
    for (let row = 0; row < 6; row += 1)
      for (let col = row % 2; col < 6; col += 2) {
        const x = col * step,
          y = row * step;
        ctx.fillRect(x, y, step, step);
      }
  },
  tips: (ctx) => {
    ctx.beginPath();
    ctx.arc(0.96, 0.78, 0.24, 0, FULL_TURN);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.3, 0.92, 0.2, 0, FULL_TURN);
    ctx.fill();
  },
  lines: (ctx) => {
    for (let x = 0.3; x < 1; x += 0.14) ctx.fillRect(x, 0, 0.06, 1);
  },
  cuff: (ctx) => ctx.fillRect(0, 0, 1, 0.3),
  slash: (ctx) => slashes(ctx, 1),
  backslash: (ctx) => slashes(ctx, -1),
  specks: (ctx) => grid(ctx, 0.17, 0.04, false),
  rings: (ctx) => grid(ctx, 0.17, 0.045, true),
  zigzag: (ctx) => {
    ctx.lineWidth = 0.07;
    for (let y = 0.2; y < 1; y += 0.26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let k = 1; k <= 8; k += 1) {
        const x = k * 0.13,
          peak = k % 2 === 1 ? y - 0.1 : y;
        ctx.lineTo(x, peak);
      }
      ctx.stroke();
    }
  },
};

import { INK, LIME } from "@/lib/game-kit/theme";

import type { SockKind } from "./kinds";
import type { Box, Point } from "./layout";

// 도형으로 그리는 양말·카드·서랍·고양이(그림 에셋이 오기 전의 모습). 색은 사이트의 두 색뿐이다.
// 양말은 한 변이 1 인 칸 안에 그린다 — 그리기 전에 자리와 크기를 옮겨 두면 좌표가 글자 그대로 읽힌다

const FULL_TURN = Math.PI * 2;
/** 규칙 그림(알약)의 너비(px) */
const RULE_WIDTH = 212;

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

/** 고양이가 건드리는 카드라는 표시: 카드 안쪽을 두르는 굵은 테두리(덮인 면에는 라임, 열린 면에는 짙은 초록) */
export function paintMark(ctx: CanvasRenderingContext2D, box: Box, isFace: boolean) {
  const pad = box.w * 0.07 + 7,
    side = box.w - pad * 2,
    corner = side * 0.14,
    x = box.x + pad,
    y = box.y + pad;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, side, side, corner);
  ctx.lineWidth = 6;
  ctx.strokeStyle = isFace ? INK : LIME;
  ctx.stroke();
  ctx.restore();
}

/** 두 자리가 서로 바뀌었다는 표시: from 과 to 를 잇는 양쪽 화살표(어느 바탕 위에서도 보이게 라임을 두른 짙은 초록) */
export function paintSwapSign(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  alpha: number,
) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    angle = Math.atan2(dy, dx),
    length = Math.hypot(dx, dy),
    head = 13;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(from.x, from.y);
  ctx.rotate(angle);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  for (const [tip, back] of [
    [0, head],
    [length, length - head],
  ]) {
    ctx.moveTo(back, -head);
    ctx.lineTo(tip, 0);
    ctx.lineTo(back, head);
  }
  ctx.lineWidth = 13;
  ctx.strokeStyle = LIME;
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** 서랍 칸에 켤레가 막 들어왔다는 표시: 칸이 라임으로 번쩍였다 잦아든다(glow 1..0) */
export function paintSlotGlow(ctx: CanvasRenderingContext2D, slot: Box, glow: number) {
  ctx.save();
  ctx.globalAlpha = glow;
  ctx.beginPath();
  ctx.roundRect(slot.x, slot.y, slot.w, slot.h, 6);
  ctx.fillStyle = LIME;
  ctx.fill();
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
    thick = box.h * 0.07,
    handleH = Math.max(6, thick),
    handleX = box.x + box.w / 2 - handleW / 2,
    handleY = box.y + height - box.h / 2 - handleH / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(box.x, box.y, box.w, height);
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.roundRect(handleX, handleY, handleW, handleH, 3);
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

/**
 * 양말을 깔고 앉은 고양이(box 안에). 짙은 카드 위에서도 보이게 라임 테를 두른다.
 * squash 0..1 = 톡 맞아 납작해진 정도(이때 눈을 찡그린다)
 */
export function paintLoaf(ctx: CanvasRenderingContext2D, box: Box, squash: number) {
  const wide = box.w * (1 + squash * 0.12),
    high = box.h * (1 - squash * 0.16),
    floorX = box.x + box.w / 2,
    floorY = box.y + box.h,
    ears = [-1, 1].map((side) => ({
      outer: 0.5 + side * 0.21,
      tip: 0.5 + side * 0.19,
      inner: 0.5 + side * 0.05,
    }));
  ctx.save();
  // 바닥(아래 가운데)을 붙들고 눌린다
  ctx.translate(floorX, floorY);
  ctx.scale(wide, high);
  ctx.translate(-0.5, -1);
  ctx.beginPath();
  ctx.ellipse(0.5, 0.7, 0.42, 0.25, 0, 0, FULL_TURN);
  ctx.moveTo(0.74, 0.36);
  ctx.arc(0.5, 0.36, 0.24, 0, FULL_TURN);
  for (const ear of ears) {
    ctx.moveTo(ear.outer, 0.28);
    ctx.lineTo(ear.tip, 0.03);
    ctx.lineTo(ear.inner, 0.15);
    ctx.closePath();
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 0.07;
  ctx.strokeStyle = LIME;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillStyle = LIME;
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 0.03;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const eyeX = 0.5 + side * 0.1,
      lidLeft = eyeX - 0.045,
      lidRight = eyeX + 0.045;
    ctx.beginPath();
    if (squash > 0.15) {
      ctx.moveTo(lidLeft, 0.34);
      ctx.lineTo(lidRight, 0.34);
      ctx.stroke();
    } else {
      ctx.arc(eyeX, 0.34, 0.042, 0, FULL_TURN);
      ctx.fill();
    }
  }
  ctx.restore();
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

/** 손가락(tip 이 끝). press 0..1 이면 눌러 내려가고 누른 자리에 고리가 번진다 */
export function paintFinger(
  ctx: CanvasRenderingContext2D,
  tip: { x: number; y: number },
  size: number,
  press: number,
) {
  const lift = (1 - press) * size * 0.3,
    ring = size * 0.2 + press * size * 0.25,
    thick = size * 0.34,
    half = thick / 2,
    nail = half * 0.55,
    y = tip.y + lift;
  ctx.save();
  if (press > 0.5) {
    ctx.globalAlpha = (1 - press) * 2 + 0.25;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, ring, 0, FULL_TURN);
    ctx.lineWidth = 4;
    ctx.strokeStyle = LIME;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.translate(tip.x, y);
  ctx.rotate(-0.3);
  ctx.beginPath();
  ctx.roundRect(-half, 0, thick, size, half);
  ctx.fillStyle = LIME;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, half, nail, Math.PI, FULL_TURN);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

/**
 * 고양이의 규칙을 그림으로: 헛짚은 양말 셋(✕) → 서랍에서 한 켤레가 나간다. 가운데가 (x, y).
 * shown 0..1 만큼 왼쪽부터 차례로 나타난다
 */
export function paintRule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shown: number,
  alpha: number,
) {
  // 왼쪽 끝·가운데 높이를 원점으로 옮겨 두고 글자 그대로의 좌표로 그린다
  const left = x - RULE_WIDTH / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(left, y);
  ctx.beginPath();
  ctx.roundRect(0, -20, RULE_WIDTH, 40, 20);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.strokeStyle = LIME;
  ctx.fillStyle = LIME;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let k = 0; k < 3; k += 1) {
    const due = (k + 1) * 0.18,
      cardX = 18 + k * 30;
    if (shown < due) break;
    paintCrossed(ctx, cardX, -11);
  }
  if (shown >= 0.68) {
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(112, 0);
    ctx.lineTo(132, 0);
    ctx.moveTo(126, -5);
    ctx.lineTo(132, 0);
    ctx.lineTo(126, 5);
    ctx.stroke();
  }
  if (shown >= 0.84) {
    const sock: Box = { x: 170, y: -19, w: 24, h: 24 };
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(146, -2, 30, 14, 3);
    ctx.stroke();
    paintSock(ctx, "stripes", sock, INK, LIME);
    ctx.lineWidth = 2;
    ctx.strokeStyle = LIME;
    ctx.beginPath();
    ctx.moveTo(161, -5);
    ctx.lineTo(167, -12);
    ctx.stroke();
  }
  ctx.restore();
}

/** 고양이 앞발: from 에서 to 쪽으로 reach(0..1)만큼 뻗는다 */
export function paintPaw(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  reach: number,
) {
  if (reach <= 0) return;
  const x = from.x + (to.x - from.x) * reach,
    y = from.y + (to.y - from.y) * reach;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, FULL_TURN);
  ctx.fill();
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = LIME;
  for (const side of [-1, 0, 1]) {
    const toeX = x + side * 5.5,
      toeY = y - 3;
    ctx.beginPath();
    ctx.arc(toeX, toeY, 2.2, 0, FULL_TURN);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 끝 장면: 침대에 풀썩 눕는다(box 의 너비에 맞춰, 높이는 너비의 0.6). flop 0..1 = 떨어져 눕는 정도, doze 0..1 = 잠드는 정도.
 * 이불 밖으로 나온 두 발에는 짝이 맞는 양말(kind)이 신겨 있다
 */
export function paintRest(
  ctx: CanvasRenderingContext2D,
  box: Box,
  flop: number,
  doze: number,
  kind: SockKind,
) {
  const drop = (flop - 1) * 0.5,
    // 떨어지는 동안 매트리스가 살짝 눌린다
    sink = flop >= 1 ? 0 : flop * 0.02,
    fallen = drop + sink,
    solid = flop * 2,
    quarter = -Math.PI / 2,
    lidEnd = Math.PI - 0.15,
    foot: Box = { x: 0, y: 0, w: 0.15, h: 0.15 };
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.w, box.w);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.fillRect(0.06, 0.48, 0.05, 0.09);
  ctx.fillRect(0.89, 0.48, 0.05, 0.09);
  ctx.beginPath();
  ctx.roundRect(0, 0.16, 0.055, 0.36, 0.02);
  ctx.fill();
  ctx.save();
  ctx.translate(0, sink);
  ctx.beginPath();
  ctx.roundRect(0, 0.36, 1, 0.14, 0.04);
  ctx.fill();
  ctx.lineWidth = 0.014;
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.roundRect(0.08, 0.275, 0.24, 0.09, 0.04);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.globalAlpha = Math.min(1, solid);
  ctx.translate(0, fallen);
  for (const shift of [0, 0.075]) {
    const footX = 0.8 + shift,
      footY = 0.34 - shift * 0.4;
    ctx.save();
    ctx.translate(footX, footY);
    ctx.rotate(quarter);
    paintSock(ctx, kind, foot);
    ctx.restore();
  }
  ctx.fillStyle = LIME;
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.arc(0.2, 0.235, 0.072, 0, FULL_TURN);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 0.011;
  ctx.beginPath();
  ctx.arc(0.225, 0.225, 0.02, 0.15, lidEnd);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0.29, 0.37);
  ctx.quadraticCurveTo(0.3, 0.2, 0.42, 0.21);
  ctx.lineTo(0.76, 0.25);
  ctx.quadraticCurveTo(0.84, 0.27, 0.84, 0.37);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (doze <= 0) return;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.w, box.w);
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 0.011;
  for (let k = 0; k < 3; k += 1) {
    const grown = doze * 3 - k;
    if (grown <= 0) break;
    const size = 0.035 + k * 0.014,
      x = 0.3 + k * 0.075,
      y = 0.12 - k * 0.06 - doze * 0.015;
    ctx.save();
    ctx.globalAlpha = Math.min(1, grown);
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(size, size);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* ─── 내부 ─────────────────────────── */

// 규칙 그림 속의 작은 양말 칸에 ✕
function paintCrossed(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.roundRect(0, 0, 22, 22, 5);
  ctx.fillStyle = LIME;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(16, 16);
  ctx.moveTo(16, 6);
  ctx.lineTo(6, 16);
  ctx.stroke();
  ctx.restore();
}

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
  // 점은 눈에 띄게 크게 — 고양이 머리 폭을 꽉 채운다
  const gap = cat.r * 0.96,
    dot = cat.r * 0.4,
    left = cat.x - (gap * (limit - 1)) / 2,
    y = cat.y + cat.r + dot * 1.5;
  ctx.save();
  ctx.lineWidth = 2.5;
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
  half: (ctx) => ctx.fillRect(0.44, 0, 0.56, 1),
  plus: (ctx) => {
    for (let row = 0; row < 4; row += 1)
      for (let col = 0; col < 4; col += 1) {
        const shift = row % 2 === 0 ? 0 : 0.14,
          x = 0.2 + col * 0.28 + shift,
          y = 0.16 + row * 0.25;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillRect(-0.08, -0.025, 0.16, 0.05);
        ctx.fillRect(-0.025, -0.08, 0.05, 0.16);
        ctx.restore();
      }
  },
  waves: (ctx) => {
    ctx.lineWidth = 0.07;
    for (let y = 0.16; y < 1; y += 0.2) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let k = 0; k < 4; k += 1) {
        const mid = k * 0.26 + 0.13,
          end = k * 0.26 + 0.26,
          dip = k % 2 === 0 ? y + 0.12 : y - 0.12;
        ctx.quadraticCurveTo(mid, dip, end, y);
      }
      ctx.stroke();
    }
  },
  argyle: (ctx) => {
    for (let row = 0; row < 4; row += 1) {
      const y = 0.14 + row * 0.26,
        x = row % 2 === 0 ? 0.44 : 0.7;
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -0.17);
      ctx.lineTo(0.13, 0);
      ctx.lineTo(0, 0.17);
      ctx.lineTo(-0.13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },
  heel: (ctx) => {
    ctx.beginPath();
    ctx.arc(0.28, 0.9, 0.3, 0, FULL_TURN);
    ctx.fill();
    ctx.fillRect(0, 0, 1, 0.14);
  },
};

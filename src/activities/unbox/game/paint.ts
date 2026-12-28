import { INK, LIME } from "@/lib/game-kit/theme";

import type { Burst, Fx } from "./fx";
import { BURST_SECONDS, POP_SECONDS, SHAKE_SECONDS } from "./fx";
import type { Layout } from "./layout";
import { slotAt, toScreen } from "./layout";
import type { Line, Point } from "./path";
import { pointAt } from "./path";
import type { Round } from "./round";
import { heldAt } from "./round";
import type { Tape } from "./tapes";
import { FIELD, GOAL } from "./tapes";

// 그리기(2D 캔버스). 두 색만 쓴다: 라임 바탕에 짙은 초록 상자, 그 위에 라임 테이프.
// 테이프의 굵기가 곧 판정이다 — 보이는 띠 밖으로 칼이 나가면 삐끗이다

const TURN = Math.PI * 2;
/** 뜯은 것 줄의 한 칸 크기(px, 반지름) */
const ITEM = 9;

/** 한 프레임에 그릴 것 */
export interface Scene {
  round: Round;
  layout: Layout;
  fx: Fx;
  /** 손짓 시연이 그어 보이는 데(길이). 시연이 없으면 null */
  demo: number | null;
  /** 흐른 시간(초) — 숨 쉬는 움직임에 쓴다 */
  time: number;
  /** 목표(열 개)를 세는 중인가 */
  isGoalOn: boolean;
  /** 열 개를 다 뜯었나 — 상자 대신 꺼낸 것들을 늘어놓는다 */
  isDone: boolean;
  /** 움직임 줄이기 */
  isCalm: boolean;
}

/** 캔버스에 한 프레임을 그린다 */
export class Painter {
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
  }

  /** 캔버스를 화면 크기(와 화소 배율)에 맞춘다. 맞춘 크기(px)를 돌려준다 */
  resize(): { width: number; height: number } {
    const { canvas } = this,
      ratio = Math.min(window.devicePixelRatio || 1, 3);
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    const wide = this.width * ratio,
      tall = this.height * ratio;
    canvas.width = Math.round(wide);
    canvas.height = Math.round(tall);
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width: this.width, height: this.height };
  }

  /** 그린다 */
  draw(scene: Scene) {
    const { ctx } = this;
    if (!ctx) return;
    const { round, layout, fx, isGoalOn } = scene;
    ctx.globalAlpha = 1;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, this.width, this.height);
    if (scene.isDone) {
      this.drawHaul(ctx, scene);
      if (fx.burst) this.drawBurst(ctx, layout, fx.burst, false);
      return;
    }
    if (isGoalOn) this.drawSlots(ctx, scene);
    ctx.save();
    this.settle(ctx, scene);
    this.drawBox(ctx, layout);
    this.drawTape(ctx, layout, round.tape, scene.demo ?? round.cut);
    this.drawScratches(ctx, layout, fx);
    this.drawKnife(ctx, scene);
    ctx.restore();
    if (fx.burst) this.drawBurst(ctx, layout, fx.burst, isGoalOn);
  }

  /* ─── 내부 ─────────────────────────── */

  // 상자의 흔들림(삐끗)과 튐(새 상자)을 좌표에 건다
  private settle(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { layout, fx, isCalm } = scene,
      { boxX, boxY, size } = layout,
      cx = boxX + size / 2,
      cy = boxY + size / 2,
      left = fx.shake / SHAKE_SECONDS,
      swing = fx.shake * 70,
      sway = Math.sin(swing) * 7 * left,
      popped = fx.pop / POP_SECONDS,
      landed = Math.min(1, popped),
      swayedX = cx + sway,
      grow = isCalm ? 1 : 0.9 + 0.1 * landed;
    ctx.translate(swayedX, cy);
    ctx.scale(grow, grow);
    ctx.translate(-cx, -cy);
  }

  private drawBox(ctx: CanvasRenderingContext2D, layout: Layout) {
    const { boxX, boxY, size, scale } = layout,
      round = 14 * scale;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, size, size, round);
    ctx.fill();
  }

  // 테이프(라임 띠) · 자를 선(점선) · 뜯은 데(굵은 실선) · 끝(고리)
  private drawTape(ctx: CanvasRenderingContext2D, layout: Layout, tape: Tape, cut: number) {
    const { line, reach } = tape,
      { scale } = layout;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = LIME;
    ctx.lineWidth = reach * 2 * scale;
    this.trace(ctx, layout, line, 0, line.total);
    ctx.stroke();

    const dash = 7 * scale;
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([dash, dash]);
    this.trace(ctx, layout, line, cut, line.total);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    if (cut > 0) {
      ctx.lineWidth = 6 * scale;
      this.trace(ctx, layout, line, 0, cut);
      ctx.stroke();
    }
    this.drawPins(ctx, layout, line, cut);
    const tail = pointAt(line, line.total),
      end = toScreen(layout, tail),
      endRadius = 6 * scale;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(end.x, end.y, endRadius, 0, TURN);
    ctx.stroke();
  }

  // 모서리의 핀: 삐끗하면 돌아갈 데. 잡은 모서리는 꽉 차고, 아직인 모서리는 빈 고리다
  private drawPins(ctx: CanvasRenderingContext2D, layout: Layout, line: Line, cut: number) {
    const held = heldAt(line.marks, cut),
      radius = 5 * layout.scale;
    ctx.fillStyle = INK;
    ctx.lineWidth = 2.5 * layout.scale;
    line.points.forEach((point, i) => {
      if (i === 0 || i === line.points.length - 1) return;
      const at = toScreen(layout, point);
      ctx.beginPath();
      ctx.arc(at.x, at.y, radius, 0, TURN);
      if (line.marks[i] <= held) ctx.fill();
      ctx.stroke();
    });
  }

  // 선의 from..to 를 길로 놓는다
  private trace(
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    line: Line,
    from: number,
    to: number,
  ) {
    const head = pointAt(line, from),
      tail = pointAt(line, to),
      first = toScreen(layout, head),
      last = toScreen(layout, tail);
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    line.points.forEach((point, i) => {
      const mark = line.marks[i];
      if (mark <= from || mark >= to) return;
      const corner = toScreen(layout, point);
      ctx.lineTo(corner.x, corner.y);
    });
    ctx.lineTo(last.x, last.y);
  }

  // 긁힌 자국: 삐끗한 자리에 라임 빗금 둘
  private drawScratches(ctx: CanvasRenderingContext2D, layout: Layout, fx: Fx) {
    const { scale } = layout,
      half = 9 * scale;
    // 상자 밖에 난 자국은 상자 가장자리로 당겨 그린다
    const far = FIELD + 18;
    for (const spot of fx.scratches) {
      const low = Math.max(-18, spot.x),
        x = Math.min(low, far),
        lowY = Math.max(-18, spot.y),
        y = Math.min(lowY, far),
        at = toScreen(layout, { x, y }),
        left = at.x - half,
        right = at.x + half,
        top = at.y - half,
        bottom = at.y + half;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(right, bottom);
      ctx.moveTo(right, top);
      ctx.lineTo(left, bottom);
      // 테이프 위에서도 상자 위에서도 보이게 짙은 테두리를 먼저 깐다
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8 * scale;
      ctx.stroke();
      ctx.strokeStyle = LIME;
      ctx.lineWidth = 3 * scale;
      ctx.stroke();
    }
  }

  // 칼(짙은 초록 점). 쥐기 전에는 고리가 숨 쉬고, 가장자리를 스치면 고리가 커진다. 시연 중에는 손가락(라임 동그라미)이 얹힌다
  private drawKnife(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, fx, demo, time, isCalm } = scene,
      { scale } = layout,
      { line } = round.tape,
      resting = pointAt(line, demo ?? round.cut),
      at = toScreen(layout, round.knife ?? resting),
      beat = time * 5,
      pulse = Math.sin(beat) * 2.5,
      breath = isCalm ? 0 : pulse,
      idle = (17 + breath) * scale,
      tense = (15 + fx.close * 9) * scale,
      isHeld = round.knife !== null,
      ring = isHeld ? tense : idle,
      body = 11 * scale,
      core = 4 * scale;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(at.x, at.y, body, 0, TURN);
    ctx.fill();
    ctx.fillStyle = LIME;
    ctx.beginPath();
    ctx.arc(at.x, at.y, core, 0, TURN);
    ctx.fill();
    if (!isHeld || fx.close > 0.05) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = (isHeld ? 4 : 2.5) * scale;
      ctx.beginPath();
      ctx.arc(at.x, at.y, ring, 0, TURN);
      ctx.stroke();
    }
    if (demo === null) return;
    const fingerX = at.x + 13 * scale,
      fingerY = at.y + 20 * scale,
      fingerRadius = 17 * scale;
    ctx.fillStyle = LIME;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(fingerX, fingerY, fingerRadius, 0, TURN);
    ctx.fill();
    ctx.stroke();
  }

  // 뜯은 것 줄: 뜯은 칸은 꺼낸 물건(꽉 찬 도형), 지금 칸은 테두리 굵은 상자, 남은 칸은 흐린 상자
  private drawSlots(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, fx, isCalm } = scene,
      flying = fx.burst ? fx.burst.slot : -1;
    for (let i = 0; i < GOAL; i += 1) {
      const at = slotAt(layout, i),
        beat = fx.party * 9 - i * 0.7,
        wave = Math.sin(beat),
        hop = fx.party > 0 && !isCalm ? Math.max(0, wave) * 9 : 0,
        y = at.y - hop;
      if (i < round.opened && i !== flying) drawItem(ctx, i, at.x, y, ITEM);
      else drawCrate(ctx, at, i === round.opened);
    }
  }

  // 다 뜯었다: 꺼낸 것 열 개가 상자 자리에 두 줄로 늘어서 차례로 들썩인다
  private drawHaul(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { layout, fx, isCalm } = scene,
      { boxX, boxY, size } = layout,
      perRow = GOAL / 2,
      gap = size / perRow,
      radius = gap * 0.3;
    for (let i = 0; i < GOAL; i += 1) {
      const column = i % perRow,
        row = (i - column) / perRow,
        beat = fx.party * 9 - i * 0.7,
        wave = Math.sin(beat),
        hop = isCalm ? 0 : Math.max(0, wave) * radius,
        x = boxX + gap * (column + 0.5),
        y = boxY + size * (0.36 + row * 0.28) - hop;
      drawItem(ctx, i, x, y, radius);
    }
  }

  // 방금 뜯긴 상자: 두 쪽으로 벌어지며 사라지고, 꺼낸 물건이 제 칸으로 날아간다
  private drawBurst(
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    burst: Burst,
    isGoalOn: boolean,
  ) {
    const { boxX, boxY, size, scale } = layout,
      spent = burst.age / BURST_SECONDS,
      ratio = Math.min(1, spent),
      eased = 1 - (1 - ratio) * (1 - ratio),
      apart = eased * size * 0.42,
      half = size / 2,
      round = 14 * scale,
      leftX = boxX - apart,
      rightX = boxX + half + apart;
    // 테두리만 그린다 — 벌어지는 동안에도 새 상자의 테이프가 가려지지 않는다(바로 다음 것을 그을 수 있다)
    ctx.globalAlpha = 1 - ratio;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.roundRect(leftX, boxY, half, size, round);
    ctx.roundRect(rightX, boxY, half, size, round);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const cx = boxX + half,
      cy = boxY + half,
      home = isGoalOn ? slotAt(layout, burst.slot) : { x: cx, y: boxY - 40 },
      // 물건은 튀어나왔다가(커졌다가) 제 칸으로 줄어들며 간다
      arc = ratio * Math.PI,
      swell = Math.sin(arc),
      radius = ITEM + swell * 26 * scale,
      x = cx + (home.x - cx) * eased,
      y = cy + (home.y - cy) * eased - swell * 46 * scale;
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 3;
    drawItem(ctx, burst.slot, x, y, radius);
    ctx.stroke();
  }
}

// 꺼낸 물건: 차례마다 동그라미·세모·마름모가 돌아가며 나온다(그림은 에셋 단계에서)
function drawItem(ctx: CanvasRenderingContext2D, index: number, x: number, y: number, r: number) {
  const kind = index % 3,
    left = x - r,
    right = x + r,
    top = y - r,
    foot = y + r * 0.85,
    peak = y - r * 1.15,
    base = y + r * 1.15;
  ctx.fillStyle = INK;
  ctx.beginPath();
  if (kind === 0) ctx.arc(x, y, r, 0, TURN);
  else if (kind === 1) {
    ctx.moveTo(x, top);
    ctx.lineTo(right, foot);
    ctx.lineTo(left, foot);
    ctx.closePath();
  } else {
    ctx.moveTo(x, peak);
    ctx.lineTo(right, y);
    ctx.lineTo(x, base);
    ctx.lineTo(left, y);
    ctx.closePath();
  }
  ctx.fill();
}

// 아직 안 뜯은 상자 한 칸
function drawCrate(ctx: CanvasRenderingContext2D, at: Point, isNow: boolean) {
  const r = isNow ? ITEM : ITEM - 2,
    side = r * 2,
    left = at.x - r,
    top = at.y - r;
  ctx.globalAlpha = isNow ? 1 : 0.32;
  ctx.strokeStyle = INK;
  ctx.lineWidth = isNow ? 3 : 2;
  ctx.strokeRect(left, top, side, side);
  ctx.globalAlpha = 1;
}

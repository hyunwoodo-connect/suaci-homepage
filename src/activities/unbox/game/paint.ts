import { INK, LIME } from "@/lib/game-kit/theme";

import type { Burst, Fx, Restick } from "./fx";
import {
  BURST_SECONDS,
  HINT_SECONDS,
  POP_SECONDS,
  restickEnd,
  scratchAlpha,
  SHAKE_SECONDS,
} from "./fx";
import type { Layout } from "./layout";
import { demoHandY, HAND, shelfAt, slotAt, toScreen } from "./layout";
import type { Line, Point } from "./path";
import { pointAt } from "./path";
import type { Round } from "./round";
import { heldAt, hoppedTo, isAtSticker, nextSticker, reachOf } from "./round";
import type { Span } from "./tapes";
import { FIELD, GOAL, LAND, STICKER, STICKER_CLEAR } from "./tapes";

// 그리기(2D 캔버스). 두 색만 쓴다: 라임 바탕에 짙은 초록 상자, 그 위에 라임 테이프.
// 테이프의 굵기가 곧 판정이다 — 보이는 띠 밖으로 칼이 나가면 삐끗이다. 빗금 친 토막은 "살살" 구간(빨리 그으면 삐끗)이다.
// 끝 화면(공용 틀의 라임 판)이 덮여도 꺼낸 물건은 남아야 하므로, 그것만 그 위에 얹힌 둘째 캔버스에 그린다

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
  /** 시연의 손이 화면에 닿아 있나(긋는 중) — 다 긋고 쉴 때는 손을 뗀다 */
  isDemoDown: boolean;
  /** 끝 화면: 꺼낸 물건이 상자 자리에서 끝 화면의 제자리로 옮겨 간 만큼(0..1) */
  rise: number;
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
  private readonly topCtx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;

  /** canvas 는 게임 화면, top 은 끝 화면 위에 얹힌 캔버스(꺼낸 물건만 그린다) */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly top: HTMLCanvasElement,
  ) {
    this.ctx = canvas.getContext("2d");
    this.topCtx = top.getContext("2d");
  }

  /** 캔버스를 화면 크기(와 화소 배율)에 맞춘다. 맞춘 크기(px)를 돌려준다 */
  resize(): { width: number; height: number } {
    const { canvas, top } = this,
      ratio = Math.min(window.devicePixelRatio || 1, 3);
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    const wide = this.width * ratio,
      tall = this.height * ratio;
    canvas.width = Math.round(wide);
    canvas.height = Math.round(tall);
    top.width = canvas.width;
    top.height = canvas.height;
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.topCtx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width: this.width, height: this.height };
  }

  /** 그린다 */
  draw(scene: Scene) {
    const { ctx } = this;
    if (!ctx) return;
    const { layout, fx, isGoalOn } = scene,
      stage = this.topCtx ?? ctx;
    this.topCtx?.clearRect(0, 0, this.width, this.height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, this.width, this.height);
    if (scene.isDone) {
      this.drawHaul(stage, scene);
      if (fx.burst) this.drawBurst(ctx, layout, fx.burst, false);
      return;
    }
    if (isGoalOn) this.drawSlots(ctx, scene);
    ctx.save();
    this.settle(ctx, scene);
    this.drawBox(ctx, layout);
    this.drawTape(ctx, scene);
    this.drawScratches(ctx, layout, fx);
    this.drawKnife(ctx, scene);
    ctx.restore();
    if (scene.demo !== null) this.drawDemoHand(ctx, scene);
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

  // 테이프(라임 띠) · "살살" 구간(빗금) · 자를 선(점선) · 뜯은 데(굵은 실선) · 끝(고리). 스티커가 덮은 토막에는 선을 긋지 않는다
  private drawTape(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, fx, demo } = scene,
      { line, stickers, gentle } = round.tape,
      reach = reachOf(round),
      { scale } = layout,
      cut = demo ?? round.cut;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = LIME;
    ctx.lineWidth = reach * 2 * scale;
    this.trace(ctx, layout, line, 0, line.total);
    ctx.stroke();
    if (fx.close > 0.05) this.drawFlare(ctx, scene);
    if (gentle) this.drawGentle(ctx, scene, gentle);

    const dash = 7 * scale;
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([dash, dash]);
    this.strokeRuns(ctx, layout, line, { from: cut, to: line.total }, stickers);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.lineWidth = 6 * scale;
    if (cut > 0) this.strokeRuns(ctx, layout, line, { from: 0, to: cut }, stickers);
    if (fx.restick) this.drawRestick(ctx, scene, fx.restick);
    this.drawPins(ctx, layout, line, cut);
    for (const sticker of stickers) this.drawSticker(ctx, scene, sticker);
    const tail = pointAt(line, line.total),
      end = toScreen(layout, tail),
      endRadius = 6 * scale;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(end.x, end.y, endRadius, 0, TURN);
    ctx.stroke();
  }

  // "살살" 구간: 테이프를 가로지르는 빗금(사다리 무늬)
  private drawGentle(ctx: CanvasRenderingContext2D, scene: Scene, gentle: Span) {
    const { round, layout } = scene,
      { scale } = layout,
      plain = ctx.lineWidth,
      bar = 3 * scale,
      gap = 7 * scale;
    ctx.save();
    ctx.lineCap = "butt";
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = plain - 6 * scale;
    ctx.setLineDash([bar, gap]);
    this.trace(ctx, layout, round.tape.line, gentle.from, gentle.to);
    ctx.stroke();
    ctx.restore();
  }

  // 손을 떼어 다시 붙는 토막: 뜯었던 선이 번쩍이며 붙는 데까지 줄어든다
  private drawRestick(ctx: CanvasRenderingContext2D, scene: Scene, restick: Restick) {
    const { round, layout, isCalm } = scene,
      { scale } = layout,
      end = restickEnd(restick),
      beat = restick.age * 50,
      isLit = Math.sin(beat) > 0 || isCalm,
      plain = ctx.lineWidth;
    this.trace(ctx, layout, round.tape.line, restick.from, end);
    ctx.strokeStyle = INK;
    ctx.lineWidth = (isLit ? 12 : 6) * scale;
    ctx.stroke();
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 4 * scale;
    if (isLit) ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = plain;
  }

  // 아슬아슬: 칼 언저리의 테이프 가장자리가 번쩍인다(띠가 잠깐 부풀어 보인다)
  private drawFlare(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, fx } = scene,
      { line } = round.tape,
      reach = reachOf(round),
      behind = round.cut - 24,
      ahead = round.cut + 24,
      from = Math.max(0, behind),
      to = Math.min(line.total, ahead),
      plain = ctx.lineWidth;
    ctx.globalAlpha = fx.close * 0.6;
    ctx.lineWidth = (reach * 2 + 14) * layout.scale;
    this.trace(ctx, layout, line, from, to);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = plain;
  }

  // 선의 run 을 긋되 gaps(스티커가 덮은 토막들, 긋는 차례대로)는 건너뛴다
  private strokeRuns(
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    line: Line,
    run: Span,
    gaps: readonly Span[],
  ) {
    let from = run.from;
    for (const gap of gaps) {
      const until = Math.min(run.to, gap.from);
      if (until > from) {
        this.trace(ctx, layout, line, from, until);
        ctx.stroke();
      }
      from = Math.max(from, gap.to);
    }
    if (run.to <= from) return;
    this.trace(ctx, layout, line, from, run.to);
    ctx.stroke();
  }

  // 파손주의 스티커("파손주의"라고 적힌 짙은 딱지)와, 그 앞의 건너뛰는 자리(고리)·넘어가는 길(점선 화살)
  private drawSticker(ctx: CanvasRenderingContext2D, scene: Scene, sticker: Span) {
    const { round, layout, fx } = scene,
      { line } = round.tape,
      reach = reachOf(round),
      { scale } = layout,
      edge = sticker.to - STICKER_CLEAR,
      head = pointAt(line, sticker.from),
      tail = pointAt(line, edge),
      a = toScreen(layout, head),
      b = toScreen(layout, tail),
      midX = (a.x + b.x) / 2,
      midY = (a.y + b.y) / 2,
      dx = b.x - a.x,
      dy = b.y - a.y,
      isFlat = Math.abs(dy) < Math.abs(dx),
      long = (STICKER - STICKER_CLEAR) * scale,
      wide = (reach * 2 + 8) * scale,
      w = isFlat ? long : wide,
      h = isFlat ? wide : long,
      left = midX - w / 2,
      top = midY - h / 2,
      corner = 5 * scale,
      isPassed = round.cut >= sticker.to;
    ctx.globalAlpha = isPassed ? 0.45 : 1;
    ctx.fillStyle = INK;
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, corner);
    ctx.fill();
    ctx.stroke();
    const letter = 15 * scale;
    drawFragile(ctx, midX, midY, letter);
    ctx.globalAlpha = 1;
    // 건너뛴 자취는 방금 건너뛴 스티커에만 남는다
    const isJustHopped = fx.hop > 0 && sticker.to === hoppedTo(round.tape, round.cut);
    if (isPassed && !isJustHopped) return;
    this.drawHop(ctx, scene, sticker, isPassed);
  }

  // 건너뛰는 자리: 고리 안에서 손을 떼면 점선 화살을 따라 스티커 너머로 간다. 칼이 고리에 들어오면 고리가 차고 깜빡인다
  private drawHop(ctx: CanvasRenderingContext2D, scene: Scene, sticker: Span, isPassed: boolean) {
    const { round, layout, time, isCalm } = scene,
      { line } = round.tape,
      reach = reachOf(round),
      { scale, boxX, boxY, size } = layout,
      wait = sticker.from - LAND / 2,
      pad = pointAt(line, wait),
      landing = pointAt(line, sticker.to),
      from = toScreen(layout, pad),
      to = toScreen(layout, landing),
      midX = (from.x + to.x) / 2,
      midY = (from.y + to.y) / 2,
      dx = to.x - from.x,
      dy = to.y - from.y,
      far = Math.hypot(dx, dy) || 1,
      nx = -dy / far,
      ny = dx / far,
      // 길은 상자 한가운데 쪽으로 휜다 — 상자 밖으로 나가지 않는다
      inward = (boxX + size / 2 - midX) * nx + (boxY + size / 2 - midY) * ny,
      side = inward < 0 ? -1 : 1,
      bulge = (reach + 46) * scale * side,
      bendX = midX + nx * bulge,
      bendY = midY + ny * bulge,
      isNext = nextSticker(round.tape, round.cut) === sticker,
      isReady = isNext && round.knife !== null && isAtSticker(round.tape, round.cut),
      beat = time * 16,
      blink = Math.sin(beat) > 0 || isCalm,
      radius = (LAND / 2 - 2) * scale,
      dash = 6 * scale,
      flow = isCalm ? 0 : -time * 40;
    if (!isPassed) {
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      ctx.lineWidth = (isReady ? 5 : 3) * scale;
      ctx.globalAlpha = isReady && blink ? 0.3 : 0;
      ctx.beginPath();
      ctx.arc(from.x, from.y, radius, 0, TURN);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
    }
    // 테이프 위에서도 상자 위에서도 보이게 짙은 선을 먼저 깐다
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(bendX, bendY, to.x, to.y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7 * scale;
    ctx.stroke();
    ctx.strokeStyle = LIME;
    ctx.lineWidth = (isReady || isPassed ? 4 : 3) * scale;
    if (!isReady && !isPassed) ctx.setLineDash([dash, dash]);
    ctx.lineDashOffset = flow;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    const bend = { x: bendX, y: bendY },
      head = 9 * scale;
    drawArrowHead(ctx, bend, to, head);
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

  // 긁힌 자국: 삐끗한 자리에 라임 빗금 둘. 잠깐 보이고 흐려진다
  private drawScratches(ctx: CanvasRenderingContext2D, layout: Layout, fx: Fx) {
    const { scale } = layout,
      half = 9 * scale;
    // 상자 밖에 난 자국은 상자 가장자리로 당겨 그린다
    const far = FIELD + 18;
    for (const { spot, age } of fx.scratches) {
      const low = Math.max(-18, spot.x),
        x = Math.min(low, far),
        lowY = Math.max(-18, spot.y),
        y = Math.min(lowY, far),
        at = toScreen(layout, { x, y }),
        left = at.x - half,
        right = at.x + half,
        top = at.y - half,
        bottom = at.y + half;
      ctx.globalAlpha = scratchAlpha(age);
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
    ctx.globalAlpha = 1;
  }

  // 칼(짙은 초록 점). 쥐기 전에는 고리가 숨 쉬고, 가장자리를 스치면(또는 "살살" 구간에서 빠르면) 고리가 커지며 칼째로 떤다.
  // 삐끗한 뒤에는 돌아간 자리에서 고리가 크게 깜빡이고, 손 그림이 "떼고 다시 대라"를 보여 준다
  private drawKnife(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, fx, demo, time, isCalm } = scene,
      { scale } = layout,
      { line } = round.tape,
      // 손을 떼어 다시 붙는 동안에는 칼도 붙는 데까지 같이 밀려 온다 — 얼마나 다시 붙었는지 눈에 보인다
      settled = fx.restick ? restickEnd(fx.restick) : round.cut,
      resting = pointAt(line, demo ?? settled),
      still = toScreen(layout, round.knife ?? resting),
      quiver = time * 70,
      shiver = time * 91,
      tremble = isCalm ? 0 : fx.close * 2.5 * scale,
      at = { x: still.x + Math.sin(quiver) * tremble, y: still.y + Math.cos(shiver) * tremble },
      beat = time * 5,
      pulse = Math.sin(beat) * 2.5,
      breath = isCalm ? 0 : pulse,
      idle = (17 + breath) * scale,
      tense = (15 + fx.close * 9) * scale,
      isHeld = round.knife !== null,
      isBack = !isHeld && fx.back > 0,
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
    if (isBack) {
      this.drawComeBack(ctx, scene, at);
      return;
    }
    if (!isHeld || fx.close > 0.05) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = (isHeld ? 4 : 2.5) * scale;
      ctx.beginPath();
      ctx.arc(at.x, at.y, ring, 0, TURN);
      ctx.stroke();
    }
  }

  // 삐끗한 뒤: 돌아간 자리에 큰 고리가 깜빡이고, 손이 떴다가 다시 닿는 그림이 되풀이된다(손가락을 아직 안 뗐으면 뗄 때까지)
  private drawComeBack(ctx: CanvasRenderingContext2D, scene: Scene, at: Point) {
    const { round, layout, fx, isCalm } = scene,
      { scale } = layout,
      beat = fx.back * 13,
      wave = Math.sin(beat),
      swell = isCalm ? 0.5 : 0.5 + 0.5 * wave,
      radius = (20 + 12 * swell) * scale;
    ctx.beginPath();
    ctx.arc(at.x, at.y, radius, 0, TURN);
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 9 * scale;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4 * scale;
    ctx.stroke();
    if (fx.back > HINT_SECONDS && round.finger === null) return;
    const lap = (fx.back % 0.9) / 0.9,
      isUp = lap < 0.45 && !isCalm,
      away = isUp ? 14 * scale : 0,
      tipX = at.x + away,
      tipY = at.y + 4 * scale + away;
    const tip = { x: tipX, y: tipY };
    drawHand(ctx, tip, scale, !isUp);
  }

  // 손짓 시연의 손: 칼에서 떨어진 데(상자 아래)에서 칼과 나란히 움직인다 — 아무 데나 대고 그어도 칼이 따라간다는 것을 보여 준다
  private drawDemoHand(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { round, layout, demo, isDemoDown } = scene,
      along = demo ?? 0,
      spot = pointAt(round.tape.line, along),
      knife = toScreen(layout, spot),
      lifted = isDemoDown ? 0 : 10 * layout.scale,
      y = demoHandY(layout, this.height) + lifted;
    const tip = { x: knife.x + lifted, y };
    drawHand(ctx, tip, layout.scale, isDemoDown);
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

  // 다 뜯었다: 꺼낸 것 열 개가 상자 자리에 두 줄로 늘어서 차례로 들썩이다가, 끝 화면이 뜨면 글을 비켜 제자리로 옮겨 가 그대로 남는다
  private drawHaul(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { layout, fx, rise, isCalm } = scene,
      { boxX, boxY, size } = layout,
      perRow = GOAL / 2,
      gap = size / perRow,
      big = gap * 0.3;
    for (let i = 0; i < GOAL; i += 1) {
      const column = i % perRow,
        row = (i - column) / perRow,
        shelf = shelfAt(layout, this.width, this.height, i),
        fromX = boxX + gap * (column + 0.5),
        fromY = boxY + size * (0.36 + row * 0.28),
        radius = big + (shelf.radius - big) * rise,
        beat = fx.party * 9 - i * 0.7,
        wave = Math.sin(beat),
        hop = isCalm ? 0 : Math.max(0, wave) * radius * 0.8,
        x = fromX + (shelf.x - fromX) * rise,
        y = fromY + (shelf.y - fromY) * rise - hop;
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

// 파손주의 딱지의 글자: 두 줄로 "파손 / 주의"(size: 글자 크기 px)
function drawFragile(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const upper = y - size * 0.52,
    lower = y + size * 0.6;
  ctx.fillStyle = LIME;
  ctx.font = `800 ${size}px Pretendard, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("파손", x, upper);
  ctx.fillText("주의", x, lower);
}

// 화살촉: from 쪽에서 날아와 tip 에 닿는다
function drawArrowHead(ctx: CanvasRenderingContext2D, from: Point, tip: Point, size: number) {
  const dx = tip.x - from.x,
    dy = tip.y - from.y,
    far = Math.hypot(dx, dy) || 1,
    ux = dx / far,
    uy = dy / far,
    backX = tip.x - ux * size * 1.5,
    backY = tip.y - uy * size * 1.5,
    leftX = backX - uy * size,
    leftY = backY + ux * size,
    rightX = backX + uy * size,
    rightY = backY - ux * size;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fillStyle = LIME;
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.3;
  ctx.fill();
  ctx.stroke();
}

// 손(검지를 편 손, 도형): tip 이 손끝이다. 닿아 있으면 손끝에 고리가 번진다
function drawHand(ctx: CanvasRenderingContext2D, tip: Point, scale: number, isDown: boolean) {
  const { x, y } = tip,
    fingerLeft = x - 6 * scale,
    fingerWide = 12 * scale,
    fingerTall = HAND * 0.62 * scale,
    palmLeft = x - 9 * scale,
    palmTop = y + HAND * 0.42 * scale,
    palmWide = 25 * scale,
    palmTall = HAND * 0.58 * scale,
    thumbLeft = x - 17 * scale,
    thumbTop = y + HAND * 0.5 * scale,
    thumbWide = 12 * scale,
    thumbTall = HAND * 0.36 * scale,
    round = 6 * scale,
    touch = y + 5 * scale,
    ripple = 14 * scale;
  if (isDown) {
    // 상자 위에서도 바탕 위에서도 보이게 두 색으로 겹쳐 긋는다
    ctx.beginPath();
    ctx.arc(x, touch, ripple, 0, TURN);
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 6 * scale;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(fingerLeft, y, fingerWide, fingerTall, round);
  ctx.roundRect(palmLeft, palmTop, palmWide, palmTall, round);
  ctx.roundRect(thumbLeft, thumbTop, thumbWide, thumbTall, round);
  // 세 도형을 한 덩어리로: 테두리를 먼저 굵게 긋고 안을 채워 바깥 테두리만 남긴다
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6 * scale;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.fillStyle = LIME;
  ctx.fill();
}

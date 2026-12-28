import { INK, LIME } from "@/lib/game-kit/theme";

import type { Fit } from "./fit";
import { fitRoom, turned } from "./fit";
import type { Fx } from "./fx";
import { POP_SECONDS, WORD_SECONDS } from "./fx";
import type { Dir } from "./room";
import { COLS, DIRS, ROWS, stride, xOf, yOf } from "./room";
import { FIRST_BONK_MS, WAVES } from "./rules";
import type { Run } from "./run";
import { comingDust } from "./run";

// 도형으로 그린 방(2D 캔버스, 두 색). 판정(run)을 읽어 그리기만 한다 — 그림이 생기면 이 파일만 갈아 끼운다

/** 한 프레임에 그릴 것 */
export interface Scene {
  run: Run;
  /** 청소기가 그려질 자리(칸 단위, 소수) */
  robotX: number;
  robotY: number;
  /** 흐른 시간(초) — 깜빡임·흔들림 */
  time: number;
  /** 이번 묶음이 떨어진 지(초) — 먼지가 통 하고 놓인다 */
  waveAge: number;
  /** 아직 한 번도 밀지 않았다 — 손짓 시연을 보여 준다 */
  isWaiting: boolean;
  /** 충전대에 누워 잠든 정도(0..1) */
  sleep: number;
  fx: Fx;
}

/** 화면의 한 점(px) */
interface Point {
  x: number;
  y: number;
}

const TAU = Math.PI * 2;
const QUARTER = Math.PI / 2;
const ANGLE: Readonly<Record<Dir, number>> = {
  right: 0,
  down: QUARTER,
  left: Math.PI,
  up: -QUARTER,
};
/** 손짓 시연이 한 쪽을 보여 주는 시간(초) */
const DEMO_BEAT = 1.1;
/** 시연하는 손가락이 가는 거리의 절반(px) */
const DEMO_REACH = 34;
/** 청소기 몸의 반지름(칸) */
const BODY = 0.42;

function clamp01(value: number): number {
  const floored = Math.max(0, value);
  return Math.min(1, floored);
}

/** 방을 그리는 붓 */
export class Painter {
  private readonly ctx: CanvasRenderingContext2D | null;
  private fit: Fit = fitRoom(390, 844);
  private width = 390;
  private height = 844;
  private font = "sans-serif";

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
  }

  /** 방이 눕혀 그려졌는가 — 손짓의 쪽을 방의 쪽으로 바꿀 때 본다 */
  get isTurned(): boolean {
    return this.fit.isTurned;
  }

  /** 화면 크기에 맞춘다 */
  resize() {
    const density = window.devicePixelRatio || 1,
      ratio = Math.min(density, 3);
    this.width = this.canvas.clientWidth || 390;
    this.height = this.canvas.clientHeight || 844;
    const wide = this.width * ratio,
      tall = this.height * ratio;
    this.canvas.width = Math.round(wide);
    this.canvas.height = Math.round(tall);
    this.fit = fitRoom(this.width, this.height);
    this.font = getComputedStyle(this.canvas).fontFamily || "sans-serif";
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** 그 칸이 화면 세로의 몇 % 자리인가(끝 화면이 거기서 번진다) */
  heightShare(cell: number): number {
    const { y } = this.spotOf(cell);
    return (y / this.height) * 100;
  }

  /** 한 프레임 */
  draw(scene: Scene) {
    const { ctx } = this;
    if (!ctx) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = LIME;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    const nudge = scene.fx.offset(scene.time);
    ctx.translate(nudge, 0);
    this.floor(ctx);
    this.furniture(ctx, scene.run);
    this.coming(ctx, scene);
    this.dust(ctx, scene);
    this.socks(ctx, scene);
    this.pops(ctx, scene.fx);
    this.robot(ctx, scene);
    this.words(ctx, scene.fx);
    ctx.restore();
    if (scene.isWaiting) this.demo(ctx, scene);
  }

  // 방의 자리(칸 단위, 소수) → 화면 px(칸의 한가운데). 눕힌 방은 가로세로를 바꾼다
  private spot(x: number, y: number): Point {
    const { left, top, cell, isTurned } = this.fit,
      across = isTurned ? y : x,
      down = isTurned ? x : y;
    return { x: left + (across + 0.5) * cell, y: top + (down + 0.5) * cell };
  }

  private spotOf(cell: number): Point {
    const x = xOf(cell),
      y = yOf(cell);
    return this.spot(x, y);
  }

  // 방의 쪽 → 화면에서의 각도
  private angle(dir: Dir): number {
    const onScreen = turned(dir, this.fit.isTurned);
    return ANGLE[onScreen];
  }

  private disc(ctx: CanvasRenderingContext2D, at: Point, size: number) {
    ctx.beginPath();
    ctx.arc(at.x, at.y, size, 0, TAU);
    ctx.fill();
  }

  private ring(ctx: CanvasRenderingContext2D, at: Point, size: number) {
    ctx.beginPath();
    ctx.arc(at.x, at.y, size, 0, TAU);
    ctx.stroke();
  }

  private floor(ctx: CanvasRenderingContext2D) {
    const { left, top, width, height, cell } = this.fit,
      right = left + width,
      bottom = top + height,
      wallLeft = left - 2,
      wallTop = top - 2,
      wallWide = width + 4,
      wallTall = height + 4;
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = top + cell; y < bottom; y += cell) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.strokeRect(wallLeft, wallTop, wallWide, wallTall);
  }

  private furniture(ctx: CanvasRenderingContext2D, run: Run) {
    const { room } = run.layout,
      { cell } = this.fit,
      half = cell / 2;
    ctx.fillStyle = INK;
    for (let at = 0; at < COLS * ROWS; at += 1) {
      if (!room.furniture[at]) continue;
      const { x, y } = this.spotOf(at),
        cornerX = x - half,
        cornerY = y - half;
      ctx.fillRect(cornerX, cornerY, cell, cell);
    }
    // 충전대: 벽에 붙은 받침과 청소기가 눕는 둥근 자리
    const dock = this.spotOf(room.dock),
      toWall = this.angle("down") - QUARTER,
      padTop = half - 6,
      seat = cell * 0.34;
    ctx.save();
    ctx.translate(dock.x, dock.y);
    ctx.rotate(toWall);
    ctx.fillRect(-half, padTop, cell, 6);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    this.ring(ctx, dock, seat);
    ctx.setLineDash([]);
  }

  private coming(ctx: CanvasRenderingContext2D, scene: Scene) {
    const size = this.fit.cell * 0.1,
      phase = scene.time * 6,
      beat = Math.sin(phase);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.3 + beat * 0.12;
    for (const at of comingDust(scene.run)) {
      const here = this.spotOf(at);
      this.ring(ctx, here, size);
    }
    ctx.globalAlpha = 1;
  }

  private dust(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { cell } = this.fit;
    ctx.fillStyle = INK;
    let order = 0;
    for (const at of scene.run.dust) {
      // 하나씩 차례로 통 하고 놓인다
      const since = (scene.waveAge - order * 0.025) / 0.18,
        grown = clamp01(since),
        swing = grown * Math.PI,
        bounce = 1 + Math.sin(swing) * 0.35,
        size = cell * 0.13 * grown * bounce,
        fluff = size * 0.55,
        off = size * 0.9,
        here = this.spotOf(at),
        above = { x: here.x + off, y: here.y - fluff },
        below = { x: here.x - off, y: here.y + fluff };
      order += 1;
      this.disc(ctx, here, size);
      this.disc(ctx, above, fluff);
      this.disc(ctx, below, fluff);
    }
  }

  private socks(ctx: CanvasRenderingContext2D, scene: Scene) {
    const phase = scene.time * 14,
      blink = Math.sin(phase) > 0 ? 0.45 : 0.2;
    for (const at of scene.run.socks) this.sock(ctx, at, 1);
    for (const at of scene.run.falling) this.sock(ctx, at, blink);
  }

  // 양말 하나: 목과 발, 목 끝의 줄무늬. 칸마다 다른 쪽으로 누워 있다
  private sock(ctx: CanvasRenderingContext2D, at: number, alpha: number) {
    const { cell } = this.fit,
      thick = cell * 0.26,
      long = cell * 0.56,
      foot = cell * 0.5,
      neckTop = -long / 2,
      footTop = long / 2 - thick,
      stripeTop = neckTop + 3,
      tilt = ((at * 37) % 7) * 0.5 - 1.5,
      here = this.spotOf(at);
    ctx.save();
    ctx.translate(here.x, here.y);
    ctx.rotate(tilt);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = INK;
    ctx.fillRect(-thick, neckTop, thick, long);
    ctx.fillRect(-thick, footTop, foot, thick);
    ctx.fillStyle = LIME;
    ctx.fillRect(-thick, stripeTop, thick, 3);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private pops(ctx: CanvasRenderingContext2D, fx: Fx) {
    const { cell } = this.fit;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const pop of fx.pops) {
      const grown = pop.age / POP_SECONDS,
        size = cell * (0.2 + grown * 0.45),
        here = this.spotOf(pop.cell);
      ctx.globalAlpha = 1 - grown;
      this.ring(ctx, here, size);
    }
    ctx.globalAlpha = 1;
  }

  private robot(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { run, time, sleep } = scene,
      body = this.fit.cell * BODY * (1 - sleep * 0.08),
      stun = run.stunMs / FIRST_BONK_MS,
      dizzy = clamp01(stun),
      shiver = time * 38,
      wobble = Math.sin(shiver) * dizzy * 0.35,
      here = this.spot(scene.robotX, scene.robotY),
      heading = this.angle(run.facing) + wobble,
      origin = { x: 0, y: 0 },
      lid = body * 0.62,
      bumper = body * 0.82;
    if (run.wave === WAVES - 1 && run.dir !== null) this.trail(ctx, here, body, run.dir);
    ctx.save();
    ctx.translate(here.x, here.y);
    ctx.rotate(heading);
    ctx.fillStyle = INK;
    this.disc(ctx, origin, body);
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 2;
    this.ring(ctx, origin, lid);
    // 코: 가는 쪽의 범퍼. 잠들면 감은 눈처럼 가늘어진다
    ctx.lineWidth = sleep > 0.5 ? 2 : 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, bumper, -0.6, 0.6);
    ctx.stroke();
    ctx.restore();
    if (run.queued !== null) this.chevron(ctx, here, body, run.queued);
    if (run.stunMs > 0) this.stars(ctx, here, body, time);
    if (sleep > 0) this.snore(ctx, here, body, scene);
  }

  // 터보: 지나온 쪽으로 옅은 그림자 둘
  private trail(ctx: CanvasRenderingContext2D, here: Point, body: number, dir: Dir) {
    const onScreen = turned(dir, this.fit.isTurned),
      [dx, dy] = stride(onScreen),
      size = body * 0.9;
    ctx.fillStyle = INK;
    for (const back of [1, 2]) {
      const far = body * 0.8 * back,
        ghost = { x: here.x - dx * far, y: here.y - dy * far };
      ctx.globalAlpha = 0.22 / back;
      this.disc(ctx, ghost, size);
    }
    ctx.globalAlpha = 1;
  }

  // 민 쪽을 바로 보여 주는 화살촉 — 꺾이는 것은 다음 칸이어도 손짓은 그 자리에서 답한다
  private chevron(ctx: CanvasRenderingContext2D, here: Point, body: number, dir: Dir) {
    const tip = body * 1.75,
      base = body * 1.2,
      wing = body * 0.5,
      toward = this.angle(dir);
    ctx.save();
    ctx.translate(here.x, here.y);
    ctx.rotate(toward);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(tip, 0);
    ctx.lineTo(base, -wing);
    ctx.lineTo(base, wing);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private stars(ctx: CanvasRenderingContext2D, here: Point, body: number, time: number) {
    const reach = body * 1.35,
      flat = reach * 0.35,
      crown = here.y - body * 0.4;
    ctx.fillStyle = INK;
    for (let k = 0; k < 3; k += 1) {
      const angle = time * 9 + (k * TAU) / 3,
        star = { x: here.x + Math.cos(angle) * reach, y: crown + Math.sin(angle) * flat };
      this.disc(ctx, star, 2.5);
    }
  }

  private snore(ctx: CanvasRenderingContext2D, here: Point, body: number, scene: Scene) {
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    for (let k = 0; k < 3; k += 1) {
      const drift = (scene.time * 0.6 + k / 3) % 1,
        size = 10 + k * 4,
        zx = here.x + body * (0.9 + k * 0.45),
        zy = here.y - body * (1 + k * 0.6) - drift * 6,
        depth = scene.sleep * 3 - k,
        shown = clamp01(depth);
      if (shown <= 0) continue;
      ctx.globalAlpha = shown;
      ctx.font = `800 ${size}px ${this.font}`;
      ctx.fillText("z", zx, zy);
    }
    ctx.globalAlpha = 1;
  }

  private words(ctx: CanvasRenderingContext2D, fx: Fx) {
    const { cell } = this.fit,
      scaled = cell * 0.55,
      size = Math.max(16, scaled);
    ctx.textAlign = "center";
    ctx.font = `800 ${size}px ${this.font}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = LIME;
    ctx.fillStyle = INK;
    for (const word of fx.words) {
      const grown = word.age / WORD_SECONDS,
        here = this.spot(word.x, word.y),
        y = here.y - cell * (0.7 + grown * 0.5),
        left = (1 - grown) * 2.5;
      ctx.globalAlpha = clamp01(left);
      ctx.strokeText(word.text, here.x, y);
      ctx.fillText(word.text, here.x, y);
    }
    ctx.globalAlpha = 1;
  }

  // 시연하는 손가락이 놓일 자리: 세운 폰은 방 아래(엄지 자리), 눕힌 화면은 방 왼쪽, 자리가 없으면 방 아래쪽 위에
  private demoSpot(): Point {
    const { left, top, height, cell } = this.fit,
      bottom = top + height,
      below = this.height - bottom;
    if (below >= 120) return { x: this.width / 2, y: bottom + (below - 92) / 2 };
    if (left >= 120) return { x: left / 2, y: top + height / 2 };
    return { x: this.width / 2, y: bottom - cell * 2.2 };
  }

  // 손짓 시연: 손가락이 한쪽으로 쓱 가면, 청소기 옆의 화살촉이 그쪽으로 켜진다(네 쪽을 차례로)
  private demo(ctx: CanvasRenderingContext2D, scene: Scene) {
    const beats = scene.time / DEMO_BEAT,
      beat = Math.floor(beats),
      within = beats - beat,
      onScreen = DIRS[(beat + 1) % DIRS.length],
      [dx, dy] = stride(onScreen),
      begun = (within - 0.15) / 0.3,
      slide = clamp01(begun),
      eased = 1 - (1 - slide) * (1 - slide),
      fade = within < 0.75 ? 1 : (1 - within) * 4,
      hand = this.demoSpot(),
      from = { x: hand.x - dx * DEMO_REACH, y: hand.y - dy * DEMO_REACH },
      gone = DEMO_REACH * 2 * eased,
      at = { x: from.x + dx * gone, y: from.y + dy * gone };
    ctx.globalAlpha = 0.28 * fade;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 16;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(at.x, at.y);
    ctx.stroke();
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = INK;
    this.disc(ctx, at, 15);
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 2.5;
    this.ring(ctx, at, 9);
    ctx.globalAlpha = slide > 0 ? fade : 0;
    const body = this.fit.cell * BODY,
      robot = this.spot(scene.robotX, scene.robotY),
      inRoom = turned(onScreen, this.fit.isTurned);
    this.chevron(ctx, robot, body, inRoom);
    ctx.globalAlpha = 1;
  }
}

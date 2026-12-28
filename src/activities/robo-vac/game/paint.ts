import { INK, LIME } from "@/lib/game-kit/theme";

import type { Fit } from "./fit";
import { fitRoom, turned } from "./fit";
import type { Aim, Fx } from "./fx";
import { DROPPED_SECONDS, POP_SECONDS, SHINE_SECONDS, TAKEN_SECONDS, WORD_SECONDS } from "./fx";
import type { Dir } from "./room";
import { COLS, isOpen, ROWS, stepFrom, stride, xOf, yOf } from "./room";
import { FIRST_BONK_MS, GOAL, WAVES } from "./rules";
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
  /** 배우는 동안 서서 기다릴 때 귀띔할 쪽(방의 쪽). 귀띔이 없으면 null */
  hint: Dir | null;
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
/** 시연하는 손가락이 가는 거리의 절반(px) — 자리가 좁으면 줄인다 */
const DEMO_REACH = 34;
/** 시연하는 손가락의 크기(px) */
const FINGER = 15;
const NAIL = FINGER * 0.6;
/** 시연 속 청소기의 빠르기(칸/초)와, 한 번 쓱 미는 데 걸리는 시간(초) */
const DEMO_SPEED = 2;
const DEMO_SWIPE = 0.3;
/** 시연: 첫 손짓이 끝나는 때(초) · 꺾고 나서 더 가는 칸 · 한 바퀴 끝의 쉼(초) */
const DEMO_GO_AT = 0.55;
const DEMO_AFTER = 2;
const DEMO_REST = 0.7;
/** 귀띔하는 손이 한 번 미는 주기(초) */
const HINT_BEAT = 1.2;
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
    if (scene.fx.shineAge !== null) this.shine(ctx, scene.fx.shineAge);
    if (scene.sleep > 0) this.lightsOut(ctx, scene.sleep);
    this.robot(ctx, scene);
    this.words(ctx, scene.fx);
    ctx.restore();
    if (scene.isWaiting) this.demo(ctx, scene);
    if (scene.hint !== null) this.hint(ctx, scene, scene.hint);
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
    const { run } = scene,
      isLastOne = !run.isEndless && run.eaten === GOAL - 1;
    for (const at of isLastOne ? run.dust : []) this.beacon(ctx, at, scene.time);
  }

  // 마지막 하나: 어디 있는지 놓치지 않게 고리가 퍼져 나간다
  private beacon(ctx: CanvasRenderingContext2D, at: number, time: number) {
    const { cell } = this.fit,
      here = this.spotOf(at);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    for (const lead of [0, 0.5]) {
      const grown = (time * 1.6 + lead) % 1,
        size = cell * (0.3 + grown * 0.75);
      ctx.globalAlpha = 1 - grown;
      this.ring(ctx, here, size);
    }
    ctx.globalAlpha = 1;
  }

  // 다 치웠다: 빗금 한 줄이 바닥을 한 번 쓸고 가고, 지나간 자리에 반짝임이 남는다
  private shine(ctx: CanvasRenderingContext2D, age: number) {
    const { left, top, width, height, cell } = this.fit,
      done = age / SHINE_SECONDS,
      band = cell * 2.2,
      lean = height * 0.35,
      travel = width + band + lean,
      head = left - band + travel * done,
      headEnd = head + band,
      footEnd = headEnd - lean,
      foot = head - lean,
      bottom = top + height;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    ctx.clip();
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(head, top);
    ctx.lineTo(headEnd, top);
    ctx.lineTo(footEnd, bottom);
    ctx.lineTo(foot, bottom);
    ctx.closePath();
    ctx.fill();
    for (let k = 0; k < 14; k += 1) {
      const x = left + ((k * 0.381966) % 1) * width,
        y = top + ((k * 0.618034 + 0.07) % 1) * height,
        passedAt = (x + (y - top) * 0.35 - left + band) / travel,
        since = (done - passedAt) * 3.2,
        swing = clamp01(since) * Math.PI,
        glow = Math.sin(swing),
        size = cell * 0.34 * glow,
        at = { x, y };
      if (glow <= 0) continue;
      ctx.globalAlpha = glow;
      this.sparkle(ctx, at, size);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 네 갈래 반짝임 하나
  private sparkle(ctx: CanvasRenderingContext2D, at: Point, size: number) {
    const waist = size * 0.22;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
      const reach = k % 2 === 0 ? size : waist,
        angle = (k * TAU) / 8,
        x = at.x + Math.cos(angle) * reach,
        y = at.y + Math.sin(angle) * reach;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // 청소기가 누우면 방의 불이 꺼진다 — 잠든 것이 방 어디를 보고 있어도 읽힌다
  private lightsOut(ctx: CanvasRenderingContext2D, sleep: number) {
    const { left, top, width, height } = this.fit;
    ctx.fillStyle = INK;
    ctx.globalAlpha = sleep * 0.14;
    ctx.fillRect(left, top, width, height);
    ctx.globalAlpha = 1;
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
    if (scene.fx.aim) this.aim(ctx, here, body, scene.fx.aim, time);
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

  // 민 쪽의 화살표: 미는 순간 뜨고, 예약된 동안 떠 있다가, 꺾이면 앞으로 튀어 나가며 사라진다.
  // 길이 끝내 안 열려 버려지면 가늘어진 채 가위표를 달고 흐려진다 — 민 것이 먹었는지를 여기서 읽는다
  private aim(ctx: CanvasRenderingContext2D, here: Point, body: number, aim: Aim, time: number) {
    const lasts = aim.state === "taken" ? TAKEN_SECONDS : DROPPED_SECONDS,
      gone = aim.state === "held" ? 0 : aim.age / lasts,
      phase = time * 12,
      beat = Math.sin(phase),
      push = aim.state === "taken" ? gone * body * 0.35 : beat * body * 0.05,
      isFaint = aim.state === "dropped";
    ctx.globalAlpha = 1 - gone;
    this.chevron(ctx, here, body, aim.dir, push, isFaint);
    ctx.globalAlpha = 1;
  }

  // 청소기 테두리에 붙은 화살촉 하나(굵은 꺾쇠). push 만큼 앞으로 나가 있고, isFaint 면 가늘게 그리고 가위표를 단다.
  // 옆 칸의 먼지·양말을 가리지 않게 몸에 바짝 붙이고, 몸과 가구 위에서도 보이게 바탕색 테두리를 먼저 깐다
  private chevron(
    ctx: CanvasRenderingContext2D,
    here: Point,
    body: number,
    dir: Dir,
    push = 0,
    isFaint = false,
  ) {
    const base = body * 0.95 + push,
      tip = base + body * 0.6,
      wing = body * 0.66,
      cross = body * 0.26,
      near = base - cross * 2.4,
      far = base - cross * 0.4,
      thick = isFaint ? 2.5 : 6,
      toward = this.angle(dir);
    ctx.save();
    ctx.translate(here.x, here.y);
    ctx.rotate(toward);
    ctx.beginPath();
    ctx.moveTo(base, -wing);
    ctx.lineTo(tip, 0);
    ctx.lineTo(base, wing);
    if (isFaint) {
      ctx.moveTo(near, -cross);
      ctx.lineTo(far, cross);
      ctx.moveTo(near, cross);
      ctx.lineTo(far, -cross);
    }
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = LIME;
    ctx.lineWidth = thick + 4;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = thick;
    ctx.stroke();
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

  // 잠든 숨: 충전대에서 방 가운데 쪽으로 커지며 떠오르는 큰 z 셋
  private snore(ctx: CanvasRenderingContext2D, here: Point, body: number, scene: Scene) {
    const { cell } = this.fit;
    ctx.fillStyle = INK;
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    for (let k = 0; k < 3; k += 1) {
      const drift = (scene.time * 0.6 + k / 3) % 1,
        size = cell * (0.8 + k * 0.55),
        zx = here.x + body + cell * k * 0.95,
        zy = here.y - cell * (1 + k * 1.5) - drift * 8,
        depth = scene.sleep * 3 - k,
        shown = clamp01(depth);
      if (shown <= 0) continue;
      ctx.globalAlpha = shown;
      ctx.font = `800 ${size}px ${this.font}`;
      ctx.strokeText("z", zx, zy);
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

  // 시연하는 손가락의 자리와 미는 거리. 늘 방 밖이다: 세운 폰은 방 아래 오른쪽(엄지 자리, 안내 글 옆),
  // 눕힌 화면은 방 왼쪽의 빈자리
  private demoSpot(): Point & { reach: number } {
    const { left, top, height } = this.fit,
      bottom = top + height,
      below = this.height - bottom,
      room = this.fit.isTurned ? left : below,
      spare = room / 2 - FINGER - 3,
      tight = Math.max(12, spare),
      reach = Math.min(DEMO_REACH, tight);
    if (this.fit.isTurned) return { x: left / 2, y: top + height / 2, reach };
    return { x: this.width - reach - FINGER - 8, y: bottom + below / 2, reach };
  }

  // 손가락이 onScreen 쪽으로 쓱 민다. slide 는 민 정도(0..1)
  private finger(ctx: CanvasRenderingContext2D, onScreen: Dir, slide: number, alpha: number) {
    const hand = this.demoSpot(),
      [dx, dy] = stride(onScreen),
      eased = 1 - (1 - slide) * (1 - slide),
      from = { x: hand.x - dx * hand.reach, y: hand.y - dy * hand.reach },
      gone = hand.reach * 2 * eased,
      at = { x: from.x + dx * gone, y: from.y + dy * gone };
    ctx.globalAlpha = 0.28 * alpha;
    ctx.strokeStyle = INK;
    ctx.lineWidth = FINGER + 1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(at.x, at.y);
    ctx.stroke();
    ctx.globalAlpha = 0.9 * alpha;
    ctx.fillStyle = INK;
    this.disc(ctx, at, FINGER);
    ctx.strokeStyle = LIME;
    ctx.lineWidth = 2.5;
    this.ring(ctx, at, NAIL);
    ctx.globalAlpha = 1;
  }

  // 시연 속 청소기가 가는 길: 한가운데에서 오른쪽으로 벽 앞까지, 거기서 열린 쪽으로 꺾어 몇 칸
  private demoPath(run: Run): { cells: number[]; corner: number; turn: Dir } {
    const { room } = run.layout;
    const cells = [room.start];
    let next = stepFrom(room.start, "right");
    while (isOpen(room, next)) {
      cells.push(next);
      next = stepFrom(next, "right");
    }
    const corner = cells.length - 1,
      above = stepFrom(cells[corner], "up"),
      turn: Dir = isOpen(room, above) ? "up" : "down";
    let after = stepFrom(cells[corner], turn);
    for (let k = 0; k < DEMO_AFTER && isOpen(room, after); k += 1) {
      cells.push(after);
      after = stepFrom(after, turn);
    }
    return { cells, corner, turn };
  }

  // 첫 화면의 시연(되풀이): 손가락이 쓱 밀면 흐린 청소기가 그쪽으로 간다. 벽에 닿기 전에 또 밀면 화살표가 먼저 뜨고,
  // 청소기는 벽 앞 그 칸에서 꺾는다 — 미리 밀어 두는 것을 글 없이 보여 준다
  private demo(ctx: CanvasRenderingContext2D, scene: Scene) {
    const { cells, corner, turn } = this.demoPath(scene.run),
      steps = cells.length - 1,
      cornerAt = DEMO_GO_AT + corner / DEMO_SPEED,
      aimAt = cornerAt - 0.65 / DEMO_SPEED,
      endAt = DEMO_GO_AT + steps / DEMO_SPEED,
      lap = endAt + DEMO_REST,
      now = scene.time % lap,
      share = (now - DEMO_GO_AT) / (endAt - DEMO_GO_AT),
      walked = clamp01(share) * steps,
      whole = Math.floor(walked),
      lastLeg = steps - 1,
      index = Math.min(lastLeg, whole),
      part = walked - index,
      from = cells[index],
      to = cells[index + 1],
      ghost = this.spot(
        xOf(from) + (xOf(to) - xOf(from)) * part,
        yOf(from) + (yOf(to) - yOf(from)) * part,
      ),
      body = this.fit.cell * BODY,
      leaving = (lap - now) / 0.3,
      coming = now / 0.2,
      fade = clamp01(leaving) * clamp01(coming),
      isSecond = now >= aimAt - DEMO_SWIPE,
      swipeEnd = isSecond ? aimAt : DEMO_GO_AT,
      swiped = (now - swipeEnd + DEMO_SWIPE) / DEMO_SWIPE,
      slide = clamp01(swiped),
      pushed: Dir = isSecond ? turn : "right",
      heading: Dir = now >= cornerAt ? turn : "right",
      onScreen = turned(pushed, this.fit.isTurned);
    this.finger(ctx, onScreen, slide, fade);
    if (now < DEMO_GO_AT) return;
    ctx.globalAlpha = 0.8 * fade;
    this.ghost(ctx, ghost, body, heading);
    ctx.globalAlpha = fade;
    if (now >= aimAt && now < cornerAt) this.chevron(ctx, ghost, body, turn);
    ctx.globalAlpha = 1;
  }

  // 시연 속 청소기: 진짜와 헷갈리지 않게 테두리만
  private ghost(ctx: CanvasRenderingContext2D, here: Point, body: number, dir: Dir) {
    const nose = this.angle(dir),
      bumper = body * 0.62,
      from = nose - 0.6,
      to = nose + 0.6;
    ctx.strokeStyle = INK;
    ctx.fillStyle = LIME;
    ctx.lineWidth = 3;
    this.disc(ctx, here, body);
    this.ring(ctx, here, body);
    ctx.lineCap = "round";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(here.x, here.y, bumper, from, to);
    ctx.stroke();
  }

  // 배우는 동안 벽 앞에 서 있으면: 손가락이 갈 만한 쪽으로 쓱 밀어 보이고, 청소기 곁에 그쪽 화살표가 깜빡인다
  private hint(ctx: CanvasRenderingContext2D, scene: Scene, dir: Dir) {
    const within = (scene.time % HINT_BEAT) / HINT_BEAT,
      begun = (within - 0.15) / 0.3,
      slide = clamp01(begun),
      fade = within < 0.75 ? 1 : (1 - within) * 4,
      body = this.fit.cell * BODY,
      robot = this.spot(scene.robotX, scene.robotY),
      onScreen = turned(dir, this.fit.isTurned);
    this.finger(ctx, onScreen, slide, fade);
    ctx.globalAlpha = slide > 0 ? fade : 0;
    this.chevron(ctx, robot, body, dir);
    ctx.globalAlpha = 1;
  }
}

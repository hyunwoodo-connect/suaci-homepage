import { freeCells, kindDeck, startCells } from "./board";
import type { Note, NoteKind } from "./board";
import { bounceOffNote, keepSteep, steerToward } from "./bounce";
import type { Ball } from "./bounce";
import {
  BALL_RADIUS,
  BATCH,
  CEILING,
  CHAIN_GAP,
  COLS,
  EASY_SECONDS,
  EDGE_ANGLE,
  FIRST_BATCH_AT,
  FREE_BATCH_EVERY,
  GOAL,
  HALF_WIDTH,
  LAST_BATCH_AT,
  LOST_Y,
  MAX_BALLS,
  MERCY_AT,
  MERCY_WIDE_AT,
  PADDLE_DEPTH,
  PADDLE_WIDTH,
  PADDLE_Y,
  REDO,
  ROWS,
  SERVE_SECONDS,
  SPEED_FROM,
  SPEED_RAMP_SECONDS,
  SPEED_TO,
  STALE_AFTER,
  TIRED_AT,
  TIRED_EVERY,
  START_NOTES,
  WIDE_SECONDS,
  WIDE_WIDTH,
} from "./rules";

// 한 판의 판정. 그림을 모른다 — 공·쿠션·포스트잇의 자리와 일어난 일만 안다.
// 30초 안에 깰 수 없는 까닭: 뗄 72장 가운데 36장은 놀고 있을 때 두 장씩 더 붙고, 마지막 두 장은 36초에 붙는다.
// 그 전에는 벽을 다 비워도 뗄 것이 남아 있다

/** 떨어진 까닭: 공에 맞아서 · 옆의 것이 터져서 · 오래 붙어 있다 제풀에 */
export type TornBy = "ball" | "burst" | "tired";

/** 판에서 일어난 일 — 그리기와 소리가 듣는다 */
export type RoundEvent =
  | { type: "launch"; ball: Ball }
  | { type: "bounce"; ball: Ball; on: "cushion" | "wall" | "ceiling" }
  | { type: "dent"; note: Note }
  | { type: "tear"; note: Note; vx: number; vy: number; chain: number; by: TornBy }
  | { type: "stick"; note: Note; why: "batch" | "redo" }
  | { type: "split"; ball: Ball }
  | { type: "wide" }
  | { type: "narrow" }
  | { type: "drop"; ball: Ball; isLast: boolean }
  | { type: "serve"; ball: Ball }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  /** goal: 목표 장수를 떼면 깬다 · free: 깬 뒤 끝없이 */
  mode: "goal" | "free";
  /** 첫 공을 쏜 뒤로 흐른 시간 */
  time: number;
  isLive: boolean;
  isCleared: boolean;
  /** 칸마다 붙은 포스트잇(row * COLS + col) */
  cells: (Note | null)[];
  balls: Ball[];
  paddleX: number;
  /** 쿠션이 넓어져 있을 남은 시간 */
  wideLeft: number;
  /** 뗀 장수(놓치면 줄어든다)와 아직 벽에 붙지 않은 장수 */
  torn: number;
  pending: number;
  nextBatchAt: number;
  /** 제풀에 떨어질 다음 때 */
  nextTiredAt: number;
  /** 새 공을 쏘기까지(공이 없을 때만) */
  serveLeft: number;
  /** 마지막으로 맞힌 뒤 흐른 시간 */
  stale: number;
  /** 이어서 뗀 수와 그것이 끊기기까지 */
  chain: number;
  chainLeft: number;
  bestChain: number;
  misses: number;
  /** 되돌아간 것과 상관없이 떼어 낸 모든 장수 */
  everTorn: number;
  deck: NoteKind[];
  seed: number;
  nextId: number;
  events: RoundEvent[];
}

/** 판정 한 걸음의 길이(초) — 공이 한 걸음에 제 반지름의 4분의 1을 넘게 가지 않는다 */
const SUBSTEP = 1 / 240;
/** 한꺼번에 떼어지는 것(터지는 포스트잇)의 둘레 */
const AROUND: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
/** 갈라진 공이 벌어지는 각도 */
const SPLIT_ANGLE = 0.62;

/** 새 판: 벽에 절반이 붙어 있고, 쿠션 위에 공 하나 */
export function startRound(seed: number): Round {
  const round: Round = {
    mode: "goal",
    time: 0,
    isLive: false,
    isCleared: false,
    cells: [],
    balls: [],
    paddleX: 0,
    wideLeft: 0,
    torn: 0,
    pending: GOAL - START_NOTES,
    nextBatchAt: FIRST_BATCH_AT,
    nextTiredAt: TIRED_AT,
    serveLeft: 0,
    stale: 0,
    chain: 0,
    chainLeft: 0,
    bestChain: 0,
    misses: 0,
    everTorn: 0,
    deck: [],
    seed: seed >>> 0 || 1,
    nextId: 1,
    events: [],
  };
  const rand = () => random(round);
  round.deck = kindDeck(rand);
  round.cells = startCells(round.deck);
  round.nextId = START_NOTES + 1;
  holdNewBall(round);
  return round;
}

/** 지금 쿠션의 폭 */
export function paddleWidth(round: Round): number {
  return round.wideLeft > 0 ? WIDE_WIDTH : PADDLE_WIDTH;
}

/** 지금 공의 빠르기 — 천천히 오른다 */
export function speedAt(time: number): number {
  const passed = time / SPEED_RAMP_SECONDS,
    t = Math.min(1, passed);
  return SPEED_FROM + (SPEED_TO - SPEED_FROM) * t;
}

/** 남은 장수(붙을 것까지) */
export function notesLeft(round: Round): number {
  return GOAL - round.torn;
}

/** 벽에 붙어 있는 장수 */
export function notesOnWall(round: Round): number {
  let count = 0;
  for (const note of round.cells) if (note) count += 1;
  return count;
}

/** 쿠션을 x 로 옮긴다(벽 안에서) */
export function movePaddle(round: Round, x: number) {
  const reach = HALF_WIDTH - paddleWidth(round) / 2 + 0.08,
    inside = Math.max(-reach, x);
  round.paddleX = Math.min(reach, inside);
}

/** 쿠션 위의 공을 쏜다 — 첫 손길에, 그리고 놓친 뒤에는 저절로 */
export function launch(round: Round) {
  if (!round.isLive) round.wideLeft = EASY_SECONDS;
  round.isLive = true;
  round.serveLeft = 0;
  const speed = speedAt(round.time);
  for (const ball of round.balls) {
    if (!ball.isHeld) continue;
    ball.isHeld = false;
    const lean = 0.16 + random(round) * 0.26,
      side = random(round) < 0.5 ? -1 : 1,
      angle = lean * side;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = Math.cos(angle) * speed;
    round.events.push({ type: "launch", ball });
  }
}

/** 깬 뒤 계속 논다: 벽에 끝없이 붙는다 */
export function freeRound(round: Round) {
  round.mode = "free";
  round.pending = 0;
  round.nextBatchAt = round.time + 0.4;
  const isEmpty = round.balls.length === 0;
  if (isEmpty && round.serveLeft <= 0) serve(round);
}

/** dt 만큼 흐른다. 일어난 일을 돌려준다(다음 걸음에 비워지므로 바로 읽는다) */
export function stepRound(round: Round, dt: number): readonly RoundEvent[] {
  round.events.length = 0;
  if (!round.isLive) {
    carryHeld(round);
    return round.events;
  }
  const whole = dt / SUBSTEP,
    count = Math.ceil(whole),
    steps = Math.max(1, count),
    h = dt / steps;
  for (let i = 0; i < steps; i += 1) {
    tick(round, h);
    // 깬 걸음에서 멈춘다 — 같은 프레임에 공을 놓쳐 되돌아가는 일이 없게
    if (round.events.some((event) => event.type === "clear")) break;
  }
  return round.events;
}

/* ─── 내부 ─────────────────────────── */

function tick(round: Round, h: number) {
  round.time += h;
  round.stale += h;
  round.chainLeft -= h;
  if (round.chainLeft <= 0) round.chain = 0;
  if (round.wideLeft > 0) {
    round.wideLeft -= h;
    if (round.wideLeft <= 0) round.events.push({ type: "narrow" });
  }
  if (round.mode === "goal" && round.time >= MERCY_WIDE_AT && round.wideLeft < 1) {
    if (round.wideLeft <= 0) round.events.push({ type: "wide" });
    round.wideLeft = 1;
  }
  stickDue(round);
  if (round.mode === "goal" && !round.isCleared && round.time >= round.nextTiredAt) {
    round.nextTiredAt += TIRED_EVERY;
    const tired = round.cells.find((note) => note !== null);
    if (tired) tear(round, tired, null, "tired");
    if (justCleared(round)) return;
  }
  if (round.serveLeft > 0) {
    round.serveLeft -= h;
    if (round.serveLeft <= 0) launch(round);
  }
  carryHeld(round);
  // 도는 동안 공이 늘거나(갈라짐) 준다(놓침) — 처음 있던 것만 돈다
  const moving = round.balls.slice();
  for (const ball of moving) {
    if (ball.isHeld) continue;
    moveBall(round, ball, h);
    if (justCleared(round)) return;
  }
}

function justCleared(round: Round): boolean {
  const last = round.events[round.events.length - 1];
  return last?.type === "clear";
}

// 때가 된 포스트잇을 붙인다. 목표가 있을 땐 정해진 장수만, 계속 놀 땐 끝없이
function stickDue(round: Round) {
  if (round.isCleared && round.mode === "goal") return;
  if (round.time < round.nextBatchAt) return;
  if (round.mode === "free") {
    const isBare = notesOnWall(round) === 0,
      count = isBare ? 8 : BATCH;
    for (let i = 0; i < count; i += 1) {
      const kind = pickKind(round);
      stick(round, kind, "batch");
    }
    round.nextBatchAt = round.time + FREE_BATCH_EVERY;
    return;
  }
  if (round.pending <= 0) return;
  const batches = (GOAL - START_NOTES) / BATCH,
    every = (LAST_BATCH_AT - FIRST_BATCH_AT) / (batches - 1);
  for (let i = 0; i < BATCH && round.pending > 0; i += 1) {
    const kind = round.deck[GOAL - round.pending];
    // 벽이 꽉 찼으면 다음 걸음에 다시 본다
    if (!stick(round, kind, "batch")) return;
    round.pending -= 1;
  }
  round.nextBatchAt += every;
}

function pickKind(round: Round): NoteKind {
  const roll = random(round) * round.deck.length;
  return round.deck[Math.floor(roll)];
}

// 빈칸 하나에 붙인다. 빈칸이 없으면 false
function stick(round: Round, kind: NoteKind, why: "batch" | "redo"): boolean {
  const free = freeCells(round.cells, round.balls);
  if (free.length === 0) return false;
  const roll = random(round) * free.length,
    at = Math.floor(roll),
    cell = free[at],
    col = cell % COLS,
    row = (cell - col) / COLS;
  const note: Note = { id: round.nextId, col, row, kind, hp: kind === "urgent" ? 2 : 1 };
  round.nextId += 1;
  round.cells[cell] = note;
  round.events.push({ type: "stick", note, why });
  return true;
}

function holdNewBall(round: Round): Ball {
  const ball: Ball = { id: round.nextId, x: 0, y: 0, vx: 0, vy: 0, isHeld: true };
  round.nextId += 1;
  round.balls.push(ball);
  carryHeld(round);
  return ball;
}

function carryHeld(round: Round) {
  for (const ball of round.balls) {
    if (!ball.isHeld) continue;
    ball.x = round.paddleX;
    ball.y = PADDLE_Y + BALL_RADIUS;
  }
}

function serve(round: Round) {
  const ball = holdNewBall(round);
  round.serveLeft = SERVE_SECONDS;
  round.events.push({ type: "serve", ball });
}

function moveBall(round: Round, ball: Ball, h: number) {
  ball.x += ball.vx * h;
  ball.y += ball.vy * h;
  const side = HALF_WIDTH - BALL_RADIUS,
    top = CEILING - BALL_RADIUS;
  if (Math.abs(ball.x) > side) {
    const sign = Math.sign(ball.x);
    ball.x = side * sign;
    ball.vx = -Math.abs(ball.vx) * sign;
    rebound(round, ball, "wall");
  }
  if (ball.y > top) {
    ball.y = top;
    ball.vy = -Math.abs(ball.vy);
    rebound(round, ball, "ceiling");
  }
  if (ball.vy < 0) catchBall(round, ball);
  const hit = bounceOffNote(round.cells, ball);
  if (hit) {
    const speed = speedAt(round.time);
    keepSteep(ball, speed);
    damage(round, hit, ball, "ball");
  }
  if (ball.y < LOST_Y) lose(round, ball);
}

// 벽·천장·쿠션에 튄 뒤: 빠르기를 맞추고, 한참 못 맞혔으면 포스트잇 쪽으로 슬쩍 꺾는다
function rebound(round: Round, ball: Ball, on: "cushion" | "wall" | "ceiling") {
  const speed = speedAt(round.time);
  const overdue = round.stale - STALE_AFTER;
  if (overdue > 0) steerToward(round.cells, ball, overdue);
  keepSteep(ball, speed);
  round.events.push({ type: "bounce", ball, on });
}

// 쿠션: 맞은 자리가 가운데에서 멀수록 옆으로 눕는다 — 겨눌 수 있다
function catchBall(round: Round, ball: Ball) {
  const bottom = ball.y - BALL_RADIUS;
  if (bottom > PADDLE_Y || ball.y < PADDLE_Y - PADDLE_DEPTH) return;
  const half = paddleWidth(round) / 2,
    off = ball.x - round.paddleX,
    reach = half + BALL_RADIUS * 0.8;
  if (Math.abs(off) > reach) return;
  const raw = off / half,
    low = Math.max(-1, raw),
    t = Math.min(1, low),
    angle = t * EDGE_ANGLE,
    speed = speedAt(round.time);
  ball.vx = Math.sin(angle) * speed;
  ball.vy = Math.cos(angle) * speed;
  ball.y = PADDLE_Y + BALL_RADIUS;
  rebound(round, ball, "cushion");
}

function lose(round: Round, ball: Ball) {
  const at = round.balls.indexOf(ball);
  if (at >= 0) round.balls.splice(at, 1);
  const isLast = round.balls.length === 0;
  round.events.push({ type: "drop", ball, isLast });
  if (!isLast) return;
  // 깬 뒤에 굴러떨어진 공은 놓친 것이 아니다
  if (round.isCleared && round.mode === "goal") return;
  round.misses += 1;
  round.chain = 0;
  round.chainLeft = 0;
  const spared = MERCY_AT.filter((at) => round.time >= at).length,
    fine = REDO - spared,
    owed = round.mode === "goal" ? Math.min(fine, round.torn) : REDO;
  for (let i = 0; i < owed; i += 1) {
    if (!stick(round, "plain", "redo")) break;
    if (round.mode === "goal") round.torn -= 1;
  }
  serve(round);
}

function damage(round: Round, note: Note, ball: Ball | null, by: TornBy) {
  round.stale = 0;
  note.hp -= 1;
  if (note.hp > 0) {
    round.events.push({ type: "dent", note });
    return;
  }
  tear(round, note, ball, by);
}

function tear(round: Round, note: Note, ball: Ball | null, by: TornBy) {
  round.cells[note.row * COLS + note.col] = null;
  round.torn += 1;
  round.everTorn += 1;
  round.chain = round.chainLeft > 0 ? round.chain + 1 : 1;
  round.chainLeft = CHAIN_GAP;
  round.bestChain = Math.max(round.bestChain, round.chain);
  const vx = ball?.vx ?? 0,
    vy = ball?.vy ?? 0;
  round.events.push({ type: "tear", note, vx, vy, chain: round.chain, by });
  const isDone = round.mode === "goal" && !round.isCleared && round.torn >= GOAL;
  if (isDone) {
    round.isCleared = true;
    round.events.push({ type: "clear" });
    return;
  }
  if (note.kind === "multi" && ball) split(round, ball);
  if (note.kind === "wide") {
    round.wideLeft = WIDE_SECONDS;
    round.events.push({ type: "wide" });
  }
  if (note.kind === "burst") burst(round, note);
}

// 터지는 포스트잇: 둘레의 여덟 칸도 같이 맞는다(급한 일은 한 번 맞은 셈)
function burst(round: Round, note: Note) {
  for (const [dc, dr] of AROUND) {
    const col = note.col + dc,
      row = note.row + dr;
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
    const near = round.cells[row * COLS + col];
    if (near) damage(round, near, null, "burst");
    if (round.isCleared && round.mode === "goal") return;
  }
}

// 공이 셋으로: 맞힌 공의 양옆으로 둘이 더 나간다
function split(round: Round, ball: Ball) {
  const speed = speedAt(round.time);
  for (const turn of [-SPLIT_ANGLE, SPLIT_ANGLE]) {
    if (round.balls.length >= MAX_BALLS) return;
    const cos = Math.cos(turn),
      sin = Math.sin(turn);
    const twin: Ball = {
      id: round.nextId,
      x: ball.x,
      y: ball.y,
      vx: ball.vx * cos - ball.vy * sin,
      vy: ball.vx * sin + ball.vy * cos,
      isHeld: false,
    };
    round.nextId += 1;
    keepSteep(twin, speed);
    round.balls.push(twin);
    round.events.push({ type: "split", ball: twin });
  }
}

// 판마다 같은 씨앗이면 같은 판이 되는 난수(mulberry32)
function random(round: Round): number {
  round.seed = (round.seed + 0x6d2b79f5) >>> 0;
  let t = round.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

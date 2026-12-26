import { countNotes, kindDeck, startCells } from "./board";
import type { Note } from "./board";
import { bounceOffNote, keepSteep, steerToward } from "./bounce";
import type { Ball } from "./bounce";
import { random } from "./state";
import type { Round, RoundEvent, TornBy } from "./state";
import { stick, stickDue } from "./supply";
import {
  BALL_RADIUS,
  CEILING,
  CHAIN_GAP,
  COLS,
  EASY_SECONDS,
  EDGE_ANGLE,
  FIRST_BATCH_AT,
  GOAL,
  HALF_WIDTH,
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
  RALLY_FULL,
  STEER_MOST,
  STEER_MOST_LAST,
  SPEED_TO,
  STALE_AFTER,
  TIRED_AT,
  TIRED_EVERY,
  START_NOTES,
  WIDE_SECONDS,
  IDLE_AFTER,
  LAST_FEW,
  STALE_AFTER_LAST,
  STEER_PER_SECOND,
  STEER_PER_SECOND_LAST,
  TWIN_SECONDS,
  WIDE_WIDTH,
} from "./rules";

// 한 판의 판정. 그림을 모른다 — 공·쿠션·포스트잇의 자리와 일어난 일만 안다.
// 뗄 것의 절반은 놀고 있을 때 두 장씩 더 붙는다: 때가 됐거나 벽이 비어 가면.
// 벽을 아무리 빨리 비워도 묶음 사이의 틈과 공의 빠르기 때문에 30초 안에는 다 뗄 수 없다(round.test 가 지킨다)

export type { Round, RoundEvent, TornBy } from "./state";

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
    lastBatchAt: 0,
    idle: 0,
    nextTiredAt: TIRED_AT,
    serveLeft: 0,
    stale: 0,
    chain: 0,
    chainLeft: 0,
    bestChain: 0,
    misses: 0,
    rally: 0,
    hasMoved: false,
    servedTorn: 0,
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

/** 지금 공의 빠르기 — 안 놓치고 받을수록 오른다(놓치면 반쯤 내려간다) */
export function ballSpeed(round: Round): number {
  const kept = round.rally / RALLY_FULL,
    t = Math.min(1, kept);
  return SPEED_FROM + (SPEED_TO - SPEED_FROM) * t;
}

/** 남은 장수(붙을 것까지) */
export function notesLeft(round: Round): number {
  return GOAL - round.torn;
}

/** 벽에 붙어 있는 장수 */
export function notesOnWall(round: Round): number {
  return countNotes(round.cells);
}

/** 쿠션을 x 로 옮긴다(벽 안에서) */
export function movePaddle(round: Round, x: number) {
  const reach = HALF_WIDTH - paddleWidth(round) / 2 + 0.08,
    inside = Math.max(-reach, x),
    to = Math.min(reach, inside);
  const moved = to - round.paddleX;
  if (Math.abs(moved) > 0.01) {
    round.idle = 0;
    round.hasMoved = true;
  }
  round.paddleX = to;
}

/** 쿠션 위의 공을 쏜다 — 첫 손길에, 그리고 놓친 뒤에는 저절로 */
export function launch(round: Round) {
  if (!round.isLive) round.wideLeft = EASY_SECONDS;
  round.isLive = true;
  round.serveLeft = 0;
  const speed = ballSpeed(round);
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
  round.idle += h;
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
  const isTired = round.time >= round.nextTiredAt && round.idle < IDLE_AFTER;
  if (round.mode === "goal" && !round.isCleared && isTired) {
    // 쉬었다 돌아와도 밀린 만큼 한꺼번에 떨어지지 않는다
    round.nextTiredAt = round.time + TIRED_EVERY;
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
    if (fade(round, ball, h)) continue;
    moveBall(round, ball, h);
    if (justCleared(round)) return;
  }
}

// 갈라져 나온 공은 때가 되면 사라진다(마지막 공은 남는다)
function fade(round: Round, ball: Ball, h: number): boolean {
  if (ball.left === undefined) return false;
  ball.left -= h;
  if (ball.left > 0 || round.balls.length <= 1) return false;
  const at = round.balls.indexOf(ball);
  round.balls.splice(at, 1);
  round.events.push({ type: "fade", ball });
  return true;
}

function justCleared(round: Round): boolean {
  const last = round.events[round.events.length - 1];
  return last?.type === "clear";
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
  round.hasMoved = false;
  round.servedTorn = 0;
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
    const speed = ballSpeed(round);
    keepSteep(ball, speed);
    damage(round, hit, ball, "ball");
  }
  if (ball.y < LOST_Y) lose(round, ball);
}

// 더 붙을 것 없이 몇 장만 남았다
function isLastFew(round: Round): boolean {
  return round.mode === "goal" && round.pending === 0 && notesLeft(round) <= LAST_FEW;
}

// 벽·천장·쿠션에 튄 뒤: 빠르기를 맞추고, 한참 못 맞혔으면 포스트잇 쪽으로 슬쩍 꺾는다
function rebound(round: Round, ball: Ball, on: "cushion" | "wall" | "ceiling") {
  const speed = ballSpeed(round);
  // 마지막 몇 장은 더 빨리, 더 많이
  const isLast = isLastFew(round),
    overdue = round.stale - (isLast ? STALE_AFTER_LAST : STALE_AFTER),
    asked = overdue * (isLast ? STEER_PER_SECOND_LAST : STEER_PER_SECOND),
    limit = isLast ? STEER_MOST_LAST : STEER_MOST;
  if (overdue > 0) steerToward(round.cells, ball, asked, limit);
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
    angle = t * EDGE_ANGLE;
  round.rally += 1;
  const speed = ballSpeed(round);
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
  const kept = round.rally / 2;
  round.rally = Math.floor(kept);
  // 이 공이 나온 뒤로 쿠션을 한 번도 안 움직였으면 그 공이 뗀 것이 다 돌아온다 — 손을 놓고는 못 깬다
  const isHandsOff = !round.hasMoved,
    spared = MERCY_AT.filter((at) => round.time >= at).length,
    fine = isHandsOff ? Math.max(REDO, round.servedTorn) : REDO - spared,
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
  round.servedTorn += 1;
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
  const speed = ballSpeed(round);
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
      left: TWIN_SECONDS,
    };
    round.nextId += 1;
    keepSteep(twin, speed);
    round.balls.push(twin);
    round.events.push({ type: "split", ball: twin });
  }
}

// 판마다 같은 씨앗이면 같은 판이 되는 난수(mulberry32)

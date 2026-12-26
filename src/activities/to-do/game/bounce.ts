import { cellX, cellY } from "./board";
import type { Note } from "./board";
import {
  BALL_RADIUS,
  CELL_HEIGHT,
  CELL_WIDTH,
  COLS,
  MIN_RISE,
  NOTE_HALF_HEIGHT,
  NOTE_HALF_WIDTH,
  ROW0_Y,
  ROWS,
  STEER_MOST,
} from "./rules";

// 공이 튀는 셈: 포스트잇에 부딪히기, 너무 눕지 않게 세우기, 헛돌 때 포스트잇 쪽으로 꺾기

/** 공 하나 */
export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 쿠션 위에 얹혀 있다(쏘기 전) */
  isHeld: boolean;
  /** 갈라져 나온 공이 사라지기까지(초). 없으면 사라지지 않는다 */
  left?: number;
}

/** 공이 포스트잇에 닿았으면 튕기고 그 포스트잇을 돌려준다(한 걸음에 한 장) */
export function bounceOffNote(cells: readonly (Note | null)[], ball: Ball): Note | null {
  const left = -(COLS * CELL_WIDTH) / 2,
    bottom = ROW0_Y - CELL_HEIGHT / 2;
  const x = ball.x - left,
    y = ball.y - bottom,
    west = x - BALL_RADIUS,
    east = x + BALL_RADIUS,
    south = y - BALL_RADIUS,
    north = y + BALL_RADIUS;
  const fromCol = cellAt(west, CELL_WIDTH, COLS),
    toCol = cellAt(east, CELL_WIDTH, COLS),
    fromRow = cellAt(south, CELL_HEIGHT, ROWS),
    toRow = cellAt(north, CELL_HEIGHT, ROWS);
  let hit: Note | null = null,
    nearest = BALL_RADIUS * BALL_RADIUS;
  for (let row = fromRow; row <= toRow; row += 1)
    for (let col = fromCol; col <= toCol; col += 1) {
      const note = cells[row * COLS + col];
      if (!note) continue;
      const gap = gapTo(note, ball),
        far = gap.x * gap.x + gap.y * gap.y;
      if (far >= nearest) continue;
      nearest = far;
      hit = note;
    }
  if (hit) pushOut(hit, ball);
  return hit;
}

/** 빠르기를 speed 로 맞추고, 너무 누운 공은 세운다 */
export function keepSteep(ball: Ball, speed: number) {
  const least = speed * MIN_RISE,
    now = Math.hypot(ball.vx, ball.vy) || 1,
    scale = speed / now;
  ball.vx *= scale;
  ball.vy *= scale;
  if (Math.abs(ball.vy) >= least) return;
  const up = ball.vy < 0 ? -1 : 1,
    side = ball.vx < 0 ? -1 : 1,
    across = speed * speed - least * least;
  ball.vy = least * up;
  ball.vx = Math.sqrt(across) * side;
}

/** 가장 가까운 포스트잇 쪽으로 꺾는다. asked: 꺾고 싶은 각(rad) — 헛돈 시간이 길수록 크다 */
export function steerToward(
  cells: readonly (Note | null)[],
  ball: Ball,
  asked: number,
  limit = STEER_MOST,
) {
  let target: Note | null = null,
    nearest = Infinity;
  for (const note of cells) {
    if (!note) continue;
    const dx = cellX(note.col) - ball.x,
      dy = cellY(note.row) - ball.y,
      far = Math.hypot(dx, dy);
    if (far >= nearest) continue;
    nearest = far;
    target = note;
  }
  if (!target) return;
  const dx = cellX(target.col) - ball.x,
    dy = cellY(target.row) - ball.y,
    wanted = Math.atan2(dy, dx),
    going = Math.atan2(ball.vy, ball.vx),
    most = Math.min(limit, asked);
  let turn = wanted - going;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  // 되돌아가라는 것은 꺾는 것이 아니다 — 다음에 튈 때를 기다린다
  if (Math.abs(turn) > Math.PI / 2) return;
  const low = Math.max(-most, turn),
    by = Math.min(most, low),
    angle = going + by,
    speed = Math.hypot(ball.vx, ball.vy);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
}

/* ─── 내부 ─────────────────────────── */

function cellAt(offset: number, size: number, count: number): number {
  const cells = offset / size,
    at = Math.floor(cells),
    low = Math.max(0, at),
    last = count - 1;
  return Math.min(last, low);
}

// 포스트잇의 네모에서 공 가운데까지 모자란 거리(네모 안이면 0, 0)
function gapTo(note: Note, ball: Ball): { x: number; y: number } {
  const dx = ball.x - cellX(note.col),
    dy = ball.y - cellY(note.row);
  const insideX = within(dx, NOTE_HALF_WIDTH),
    insideY = within(dy, NOTE_HALF_HEIGHT);
  return { x: dx - insideX, y: dy - insideY };
}

// 닿은 면의 바깥으로 밀어내고 그 면에서 튕긴다
function pushOut(note: Note, ball: Ball) {
  const gap = gapTo(note, ball),
    far = Math.hypot(gap.x, gap.y);
  let nx = 0,
    ny = 0,
    depth = 0;
  if (far > 1e-6) {
    nx = gap.x / far;
    ny = gap.y / far;
    depth = BALL_RADIUS - far;
  } else {
    // 공 가운데가 네모 안까지 들어왔다: 덜 들어간 쪽으로 뺀다
    const dx = ball.x - cellX(note.col),
      dy = ball.y - cellY(note.row),
      deepX = NOTE_HALF_WIDTH - Math.abs(dx),
      deepY = NOTE_HALF_HEIGHT - Math.abs(dy);
    if (deepX < deepY) {
      nx = dx < 0 ? -1 : 1;
      depth = deepX + BALL_RADIUS;
    } else {
      ny = dy < 0 ? -1 : 1;
      depth = deepY + BALL_RADIUS;
    }
  }
  ball.x += nx * depth;
  ball.y += ny * depth;
  const into = ball.vx * nx + ball.vy * ny;
  if (into >= 0) return;
  ball.vx -= 2 * into * nx;
  ball.vy -= 2 * into * ny;
}

// -most 와 most 사이로
function within(value: number, most: number): number {
  const low = Math.max(-most, value);
  return Math.min(most, low);
}

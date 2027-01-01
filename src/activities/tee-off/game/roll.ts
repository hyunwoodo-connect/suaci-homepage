import { clamp } from "@/lib/game-kit/maths";

import type { Spot } from "./course";
import type { Bar, Ground, What } from "./ground";
import { BALL, DEEP, LIFT, shoulder } from "./ground";

// 공이 한 걸음 구르는 셈. 진짜 공도 미리 보여 주는 점선도 이것으로 굴려, 보인 길과 실제가 같다

/** 규칙이 한 번에 셈하는 시간(초). 점선과 진짜 공이 같은 걸음으로 굴러야 길이 같다 */
export const TICK = 1 / 120;
/** 가장 센 샷과 가장 약한 샷의 빠르기(m/s) */
export const FAST = 11,
  SLOW = 2.2;
/** 벽 · 머그컵 · 움직이는 것에 튕기고 남는 몫 */
const BOUNCE = { rail: 0.78, mug: 1.1, mover: 0.7 } as const;
/** 느려지는 정도: 늘 · 빠르기마다 · 종이 더미 · 거의 섰을 때 */
const DRAG = { roll: 1.7, air: 0.38, paper: 15, late: 5 } as const;
/** 이보다 느리면 선 것이다 */
export const STILL = 0.4;
/** 구멍: 이 안에 이보다 느리게 들어오면 빠진다 · 이 안을 이보다 느리게 스치면 끌려 온다 */
export const SINK = { near: 0.55, speed: 3.3 } as const,
  TUG = { near: 1.25, speed: 2.8, pull: 8 } as const;
/** 도장의 테두리에 눌린 공이 미끄러져 나오는 빠르기(m/s): 깊이 물릴수록(m 마다 deeper) 빠르고, 이보다 빠른 공은 제 빠르기로 간다 */
const SLIP = { least: 0.5, deeper: 8.5, most: 6 } as const;
/** 도장에 옆에서 부딪힌 공이 물려도 되는 깊이 · 이 안쪽이면 도장 밑이다(m) */
const GRAZE = 0.14,
  UNDER = 0.1;
/** 미끄러져 나올 길을 찾는 방향(라디안): 곧장 밖으로, 벽이 막으면 옆으로 */
const TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5] as const;
/** 공이 한 걸음에 옮겨지는 한도(m): 가장 빠른 공(0.09)보다 조금 크다 — 넘으면 순간이동으로 보인다 */
const SHOVE = 0.115;
/** 서랍이 벽으로 미는 공: 벽까지 남은 틈이 이보다 좁으면(m) 옆으로 미끄러져 나온다 */
const PINCH = { gap: 0.65, least: 0.6, deeper: 7.5 } as const;
/** 낀 공을 한 걸음에 풀어 보는 번수 */
const SQUEEZE = 6;
/** 한 샷이 구르는 가장 긴 시간(초) */
export const ROLL = 5;

/** 굴러가는 점 */
export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** 굴리는 동안 생긴 일을 받는 곳. 점선은 튕김만 세고, 진짜 공은 모두 듣는다 */
export interface Ear {
  bump?(what: What, speed: number, x: number, y: number): void;
  stamped?(): void;
}

/** 구멍이 봐주는 정도 */
export interface Mercy {
  near: number;
  speed: number;
  /** 구멍이 끌어당기는 둘레가 이만큼(m) 넓어진다 */
  reach: number;
}

/**
 * 공을 dt 만큼 굴린다. time 을 안 주면 움직이는 것은 없는 셈 친다(점선).
 * 구멍에 빠졌으면 "sink", 물이면 "out", 섰으면 "still", 너무 빨라 구멍을 넘는 중이면 "over"
 */
export function roll(
  ground: Ground,
  ball: Mote,
  dt: number,
  mercy: Mercy,
  time?: number,
  ear: Ear = {},
): "go" | "sink" | "out" | "still" | "over" {
  const { course } = ground,
    { cup, shreds = [], belts = [] } = course;
  let speed = Math.hypot(ball.vx, ball.vy);
  const toX = cup[0] - ball.x,
    toY = cup[1] - ball.y,
    away = Math.hypot(toX, toY);
  let slow = DRAG.roll + speed * DRAG.air + (speed < 1.3 ? DRAG.late : 0);
  for (const { at, half } of shreds)
    if (((ball.x - at[0]) / half[0]) ** 2 + ((ball.y - at[1]) / half[1]) ** 2 < 1)
      slow += DRAG.paper;
  const slowed = speed - slow * dt,
    kept = Math.max(0, slowed) / (speed || 1);
  ball.vx *= kept;
  ball.vy *= kept;
  let isPushed = false;
  for (const { at, half, push } of belts) {
    const offX = ball.x - at[0],
      offY = ball.y - at[1];
    if (Math.abs(offX) > half[0] || Math.abs(offY) > half[1]) continue;
    // 멈춰 선 공도 밀린다: 바닥이 잡는 힘보다 세게 민다
    const grip = speed < 1.3 ? 1 + DRAG.late / Math.hypot(...push) : 1;
    ball.vx += push[0] * grip * dt;
    ball.vy += push[1] * grip * dt;
    isPushed = true;
  }
  // 무빙워크 위에서는 넓혀 주지 않는다: 미는 힘과 끄는 힘이 비겨 공이 안 선다
  const reach = isPushed ? 0 : mercy.reach;
  if (away < TUG.near + reach && speed < TUG.speed + reach * 2) {
    const pull = (TUG.pull * dt) / (away || 1);
    ball.vx += toX * pull;
    ball.vy += toY * pull;
    // 넓어진 둘레에서는 벽 너머의 구멍에 끌린 채 안 서는 일이 없게, 느려지면 선다
    isPushed ||= away < TUG.near;
  }
  const from: Spot = [ball.x, ball.y];
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  settle(ground, ball, from, time, ear);
  if (!ground.isOn(ball.x, ball.y)) return "out";
  speed = Math.hypot(ball.vx, ball.vy);
  if (away < mercy.near) return speed < mercy.speed ? "sink" : "over";
  return speed < STILL && !isPushed ? "still" : "go";
}

/** 공이 끝까지 구르면 어디서 어떻게 멈추나. time 을 안 주면 움직이는 것은 없는 셈 친다 */
export function rollOut(ground: Ground, from: Mote, mercy: Mercy, time?: number) {
  const ball = { ...from };
  let t = 0,
    bounces = 0,
    isStamped = false;
  const ear: Ear = { stamped: () => void (isStamped = true), bump: () => void (bounces += 1) };
  while (t < ROLL) {
    const now = time === undefined ? undefined : time + t,
      end = roll(ground, ball, TICK, mercy, now, ear);
    t += TICK;
    if (isStamped) return { end: "stamped" as const, x: ball.x, y: ball.y, seconds: t, bounces };
    if (end === "sink" || end === "out" || end === "still")
      return { end, x: ball.x, y: ball.y, seconds: t, bounces };
  }
  return { end: "still" as const, x: ball.x, y: ball.y, seconds: t, bounces };
}

/** 당긴 정도(0..1) → 빠르기 */
export function speedOf(power: number): number {
  return SLOW + (FAST - SLOW) * power;
}

/** 벽과 움직이는 것에서 공을 떼어 놓는다. 둘 사이에 낀 공은 몇 번 더 밀어 본다 */
export function settle(
  ground: Ground,
  ball: Mote,
  [fromX, fromY]: Spot,
  time: number | undefined,
  ear: Ear,
) {
  for (let round = 0; round < SQUEEZE; round += 1) {
    const { x, y } = ball;
    if (time !== undefined) meetMovers(ground, ball, time, ear);
    const isPressed = ball.x !== x || ball.y !== y;
    meetWalls(ground, ball, ear);
    if (!isPressed) break;
  }
  const dx = ball.x - fromX,
    dy = ball.y - fromY,
    far = Math.hypot(dx, dy);
  if (time === undefined || far <= SHOVE) return;
  // 한꺼번에 옮기지 않는다: 남은 몫은 다음 걸음에. 벽은 그래도 안 뚫는다
  ball.x = fromX + (dx / far) * SHOVE;
  ball.y = fromY + (dy / far) * SHOVE;
  meetWalls(ground, ball, {});
}

/* ─── 내부 ─────────────────────────── */

function meetWalls(ground: Ground, ball: Mote, ear: Ear) {
  for (const bar of ground.still) {
    const bounce = bar.what === "mug" ? BOUNCE.mug : BOUNCE.rail;
    meet(ball, bar, 0, 0, bounce, ear);
  }
}

function meetMovers(ground: Ground, ball: Mote, time: number, ear: Ear) {
  const { drawers = [], chairs = [], stamps = [] } = ground.course;
  for (const [i, { at, half }] of drawers.entries()) {
    const { x, v } = ground.drawer(i, time),
      bar: Bar = { a: [x - half, at[1]], b: [x + half, at[1]], r: DEEP, what: "drawer" };
    meet(ball, bar, v, 0, BOUNCE.mover, ear);
    const end = x + Math.sign(v) * half;
    pinch(ground, ball, end, at[1], v);
  }
  for (const [i, { at, arm, arms, rate }] of chairs.entries()) {
    const turn = ground.chair(i, time);
    for (let k = 0; k < arms; k += 1) {
      const angle = turn + (k / arms) * Math.PI * 2,
        tip: Spot = [at[0] + Math.cos(angle) * arm, at[1] + Math.sin(angle) * arm],
        // 닿은 자리의 다리 빠르기
        vx = -(ball.y - at[1]) * rate,
        vy = (ball.x - at[0]) * rate;
      meet(ball, { a: at, b: tip, r: 0.17, what: "chair" }, vx, vy, BOUNCE.mover, ear);
    }
  }
  for (const [i, { at, r }] of stamps.entries()) {
    const dx = ball.x - at[0],
      dy = ball.y - at[1],
      away = Math.hypot(dx, dy),
      off = away - r,
      deep = BALL - off;
    if (off >= BALL) continue;
    const { lift } = ground.stamp(i, time);
    if (lift * LIFT >= shoulder(off)) continue;
    const before = time - 0.06,
      isComing = ground.stamp(i, before).lift > lift,
      isGoingIn = ball.vx * dx + ball.vy * dy < 0;
    // 내려오는 도장이 꼭대기에 닿은 공은 찍히고, 이미 내려온 도장에는 튕기고, 테두리에 물린 공은 미끄러져 나온다
    if (isComing && off < UNDER) ear.stamped?.();
    else if (isGoingIn && off > BALL - GRAZE)
      meet(ball, { a: at, b: at, r, what: "stamp" }, 0, 0, BOUNCE.mover, ear);
    else squirt(ground, ball, at, deep, ear);
  }
}

/** 서랍의 끝이 벽 쪽으로 미는 공은 벽에 닿기 전부터 옆으로 미끄러진다: 끼었다가 튀지 않는다 */
function pinch(ground: Ground, ball: Mote, endX: number, endY: number, v: number) {
  const way = Math.sign(v),
    dx = (ball.x - endX) * way,
    dy = ball.y - endY,
    clear = BALL + DEEP,
    near = Math.hypot(dx, dy);
  if (dx < 0 || Math.abs(dy) >= clear || near > clear + 0.04) return;
  const ahead = ball.x + way * PINCH.gap;
  if (ground.room(ahead, ball.y) >= BALL) return;
  const open = (side: number) => ground.room(ball.x, ball.y + side * 0.3) >= BALL - 0.01,
    leaning = dy < 0 ? -1 : 1,
    side = open(leaning) || !open(-leaning) ? leaning : -leaning,
    speed = PINCH.least + (clear - dy * side) * PINCH.deeper,
    sliding = ball.vy * side,
    slid = Math.max(speed, sliding);
  ball.vy = slid * side;
}

/** 도장의 테두리에 물린 공: 자리는 그대로 두고 밖으로 가는 빠르기만 준다. 그동안 도장은 공의 어깨에 얹혀 있다 */
function squirt(ground: Ground, ball: Mote, at: Spot, deep: number, ear: Ear) {
  const dx = ball.x - at[0],
    dy = ball.y - at[1],
    away = Math.hypot(dx, dy) || 1,
    outward = (ball.vx * dx + ball.vy * dy) / away;
  if (outward > SLIP.most) return;
  const straight = Math.atan2(dy, dx),
    // 이미 옆으로 흐르고 있으면 그쪽부터 본다
    side = ball.vx * -dy + ball.vy * dx < 0 ? -1 : 1,
    turn = TURNS.find((each) => {
      const way = straight + each * side,
        x = ball.x + Math.cos(way) * 0.15,
        y = ball.y + Math.sin(way) * 0.15;
      return ground.room(x, y) >= BALL - 0.01;
    }),
    way = straight + (turn ?? 0) * side,
    speed = SLIP.least + deep * SLIP.deeper,
    hit = speed - outward;
  ball.vx = Math.cos(way) * speed;
  ball.vy = Math.sin(way) * speed;
  if (hit > 2.5 && turn !== undefined) ear.bump?.("stamp", hit, ball.x, ball.y);
}

/** 공이 굵은 선분에 닿았으면 밀어내고 튕긴다. (vx, vy) 는 그것이 움직이는 빠르기 */
function meet(ball: Mote, bar: Bar, vx: number, vy: number, bounce: number, ear: Ear) {
  const { a, b, r, what } = bar,
    lx = b[0] - a[0],
    ly = b[1] - a[1],
    room = BALL + r;
  // 점선 한 줄에 수천 번 부른다: 멀리 있는 것은 먼저 거른다
  if (
    ball.x < Math.min(a[0], b[0]) - room ||
    ball.x > Math.max(a[0], b[0]) + room ||
    ball.y < Math.min(a[1], b[1]) - room ||
    ball.y > Math.max(a[1], b[1]) + room
  )
    return;
  const long = lx * lx + ly * ly,
    share = long ? ((ball.x - a[0]) * lx + (ball.y - a[1]) * ly) / long : 0,
    on = clamp(share, 0, 1),
    px = a[0] + lx * on,
    py = a[1] + ly * on,
    dx = ball.x - px,
    dy = ball.y - py,
    away = Math.hypot(dx, dy),
    least = room;
  if (away >= least || away === 0) return;
  const nx = dx / away,
    ny = dy / away;
  ball.x = px + nx * least;
  ball.y = py + ny * least;
  const closing = (ball.vx - vx) * nx + (ball.vy - vy) * ny;
  if (closing >= 0) return;
  ball.vx -= (1 + bounce) * closing * nx;
  ball.vy -= (1 + bounce) * closing * ny;
  ear.bump?.(what, -closing, px, py);
}

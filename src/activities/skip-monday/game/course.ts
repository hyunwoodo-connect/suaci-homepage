// 달력의 길: 날짜 칸이 어디에 얼마나 크게 놓였나. 처음 네 주는 정해 둔 심술을 판마다 섞고, 그 뒤(계속 놀기)는 주마다 새로 뽑는다.
// 바닥은 xz 평면이고 길은 화면 오른쪽 위(-z)와 왼쪽 위(-x)를 번갈아 간다. 단위는 m

import { shuffled } from "@/lib/game-kit/random";

/** 나아가는 쪽: 화면 오른쪽 위(-z) · 왼쪽 위(-x) */
export type Way = "right" | "left";

/** 칸의 종류: 평범한 날 · 월요일(가라앉는다) · 회의(밀렸다 당겨진다) · 야근(줄었다 늘었다 한다) · 공휴일(튕겨 준다) · 주말 */
export type DayKind = "plain" | "monday" | "meeting" | "overtime" | "holiday" | "weekend";

/** 바닥 위의 자리 */
export interface Spot {
  x: number;
  z: number;
}

/** 날짜 칸 하나 */
export interface Day {
  /** 몇 번째 주(0부터)·무슨 요일(0 월 … 4 금, 5 주말) */
  week: number;
  weekday: number;
  kind: DayKind;
  /** 앞 칸에서 이 칸으로 오는 쪽 */
  way: Way;
  /** 한가운데 */
  x: number;
  z: number;
  /** 한 변의 반 */
  half: number;
  /** 밟힌 때(판의 시각). 밟히면 움직이던 칸이 그 자리에 멈춘다 */
  stoppedAt: number | null;
}

/** 한 주의 칸 수(월~금과 주말 섬) */
export const DAYS_IN_WEEK = 6;
/** 주말 섬의 요일 자리 */
export const WEEKEND = 5;
/** 주말 섬 한 변의 반 */
const WEEKEND_HALF = 1.75;

/** 회의 칸이 오가는 폭(m)과 한 번 도는 시간(초) */
const MEETING_REACH = 0.5,
  MEETING_SECONDS = 2.8;
/** 야근 칸이 줄었다 느는 정도와 한 번 도는 시간(초) */
const OVERTIME_SWING = 0.24,
  OVERTIME_SECONDS = 2.6;

/** 칸 하나의 설계: 종류 · 앞 칸과의 사이(가운데에서 가운데) · 한 변의 반 */
type Plan = readonly [kind: DayKind, gap: number, half: number];

/** 정해 둔 네 주. 첫 주는 손을 익히고, 둘째 주부터 심술이 하나씩 는다. 마지막 주에는 빨간 날이 하나 있다 */
const WEEKS: readonly (readonly Plan[])[] = [
  [
    ["monday", 0, 0.8],
    ["plain", 2.3, 0.76],
    ["plain", 2.6, 0.72],
    ["plain", 2.2, 0.66],
    ["plain", 2.8, 0.66],
    ["weekend", 3.5, WEEKEND_HALF],
  ],
  [
    ["monday", 3.1, 0.56],
    ["plain", 2.2, 0.56],
    ["meeting", 2.7, 0.58],
    ["plain", 2.1, 0.5],
    ["meeting", 2.9, 0.56],
    ["weekend", 3.6, WEEKEND_HALF],
  ],
  [
    ["monday", 3.1, 0.5],
    ["plain", 2.4, 0.5],
    ["overtime", 2.9, 0.6],
    ["plain", 2, 0.44],
    ["overtime", 3, 0.58],
    ["weekend", 3.7, WEEKEND_HALF],
  ],
  [
    ["monday", 3.1, 0.48],
    ["plain", 2.6, 0.47],
    ["holiday", 2.2, 0.48],
    ["meeting", 3, 0.52],
    ["overtime", 2.4, 0.56],
    ["weekend", 3.8, WEEKEND_HALF],
  ],
];

/** 정해 둔 주의 수 */
export const PLANNED_WEEKS = WEEKS.length;

/** 길의 끝(last, 없으면 처음)에 한 주를 잇는다. seed: 판의 씨앗 — 판마다 요일의 차례와 사이가 다르다(0 이면 설계 그대로) */
export function buildWeek(week: number, last: Day | null, seed = 0): Day[] {
  const known = WEEKS[week],
    plans = known ? mixWeek(known, week, seed) : drawWeek(week, seed);
  const days: Day[] = [];
  let before = last;
  plans.forEach(([kind, gap, half], weekday) => {
    const way = wayInto(week, weekday);
    const step = stepOf(way);
    const x = (before?.x ?? 0) + step.x * gap,
      z = (before?.z ?? 0) + step.z * gap;
    const day: Day = { week, weekday, kind, way, x, z, half, stoppedAt: null };
    days.push(day);
    before = day;
  });
  return days;
}

/** 그쪽으로 1m 갈 때의 바닥 움직임 */
export function stepOf(way: Way): Spot {
  return way === "right" ? RIGHT : LEFT;
}

/** 그 시각의 칸 한가운데(회의 칸은 오가는 쪽으로 밀렸다 당겨진다) */
export function centreOf(day: Day, time: number, out: Spot = { x: 0, z: 0 }): Spot {
  out.x = day.x;
  out.z = day.z;
  if (day.kind !== "meeting") return out;
  const phase = turnOf(day, time, MEETING_SECONDS),
    shift = Math.sin(phase) * MEETING_REACH;
  const step = stepOf(day.way);
  out.x += step.x * shift;
  out.z += step.z * shift;
  return out;
}

/** 그 시각의 칸 한 변의 반(야근 칸은 줄었다 늘었다 한다) */
export function halfOf(day: Day, time: number): number {
  if (day.kind !== "overtime") return day.half;
  const phase = turnOf(day, time, OVERTIME_SECONDS);
  return day.half * (1 + Math.sin(phase) * OVERTIME_SWING);
}

/* ─── 내부 ─────────────────────────── */

/** 판마다 더 벌어지는 사이의 끝(m) */
const MORE_GAP = 0.35;

const RIGHT: Spot = { x: 0, z: -1 },
  LEFT: Spot = { x: -1, z: 0 };

function turnOf(day: Day, time: number, seconds: number): number {
  const at = day.stoppedAt ?? time;
  return (at / seconds) * Math.PI * 2 + day.week * 1.3 + day.weekday;
}

// 칸마다 쪽을 번갈아 간다. 월요일로 들어가는 쪽과 화요일로 들어가는 쪽만 같다 — 그래서 주말에서 멀리 뛰면 월요일을 통째로 건너뛸 수 있다
function wayInto(week: number, weekday: number): Way {
  const turns = Math.max(weekday, 1) + week;
  return turns % 2 === 1 ? "right" : "left";
}

// 정해 둔 주를 판마다 섞는다: 수·목·금의 차례가 바뀌고 사이가 조금씩 다르다. 월요일·화요일·주말은 제자리다(첫 주는 손을 익히는 주라 그대로)
function mixWeek(plans: readonly Plan[], week: number, seed: number): readonly Plan[] {
  if (seed === 0 || week === 0) return plans;
  const from = seed + week * 101,
    rand = randomFrom(from),
    [monday, tuesday, ...rest] = plans,
    weekend = rest[rest.length - 1],
    inner = rest.slice(0, -1),
    middle = shuffled(inner, rand);
  const moved = middle.map(([kind, gap, half]): Plan => [kind, gap + rand() * MORE_GAP, half]);
  return [monday, tuesday, ...moved, weekend];
}

// 계속 놀기의 주: 칸은 조금씩 작아지고(바닥이 있다) 심술은 아무 데나 온다. 같은 주는 늘 같은 모양이다
function drawWeek(week: number, seed: number): Plan[] {
  const from = week + seed,
    rand = randomFrom(from);
  const later = week - PLANNED_WEEKS,
    harder = later * 0.015,
    shrink = Math.min(0.08, harder);
  const plans: Plan[] = [["monday", 3.1, 0.54]];
  for (let weekday = 1; weekday < WEEKEND; weekday += 1) {
    const roll = rand(),
      kind = pickKind(roll, weekday);
    const spare = kind === "plain" ? 0 : 0.08;
    const gap = 2 + rand() * 1,
      half = 0.52 + rand() * 0.08 + spare - shrink;
    plans.push([kind, gap, half]);
  }
  plans.push(["weekend", 3.7, WEEKEND_HALF]);
  return plans;
}

function pickKind(roll: number, weekday: number): DayKind {
  // 화요일은 월요일 너머로 멀리 뛰어 닿는 자리라 얌전히 둔다
  if (weekday === 1 || roll < 0.35) return "plain";
  if (roll < 0.62) return "meeting";
  return roll < 0.9 ? "overtime" : "holiday";
}

// 씨앗이 같으면 같은 차례의 수(0..1)를 낸다
function randomFrom(seed: number): () => number {
  let state = (seed + 1) * 0x9e3779b1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

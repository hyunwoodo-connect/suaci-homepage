import { WALKIES_GOAL } from "../goal";
import type { Section } from "./rules";
import { LANES, sectionAt } from "./rules";

// 길에 놓는 것. 14m 남짓마다 한 줄(row)을 놓고, 줄마다 지나갈 칸이 하나는 있다.
// 손에 든 공과 길에 놓인 공을 더한 수는 간 거리에 매인 몫(ballBudget)을 넘지 않는다 — 무엇을 해도 스무 번째 공은 530m 앞에
// 나오지 않아 30초 안에 깰 수 없고, 놓치거나 떨어뜨린 만큼은 앞에 다시 놓여 못하는 사람도 끝이 멀어지지 않는다.
// 스무 번째 공의 몫이 생기는 자리는 늘 같다 — 안 넘어진 판끼리는 운이 아니라 빠르기(이어 줍기)로 갈린다

/** 놓이는 것: 공·뼈다귀, 뛰는 것(벤치), 숙이는 것(현수막), 비키는 것(수레·유아차), 웅덩이·비둘기 */
export type ThingKind =
  "ball" | "bone" | "bench" | "gate" | "cart" | "stroller" | "puddle" | "pigeons";

/** 길 위의 것 하나 */
export interface Thing {
  id: number;
  kind: ThingKind;
  lane: number;
  s: number;
  /** 높이(m) — 공만 쓴다 */
  y: number;
  /** 배우는 줄의 것 — 그 앞에서 기다려 주고, 넘어뜨리지 않는다 */
  isLesson?: boolean;
}

/** 길을 놓는 사람 */
export interface Course {
  rand: () => number;
  nextId: number;
  /** 다음 줄의 자리(m)와 차례 */
  rowAt: number;
  rowIndex: number;
  boneAt: number;
  /** 손에 든 공과 길에 놓인 공(놓치거나 떨어뜨리면 준다) */
  out: number;
  /** 떨어뜨려서 뒤로 밀린 길(m) — 공의 몫이 그만큼 늦게 생긴다 */
  debt: number;
  /** 아직 못 깬 사람의 길 — 처음 네 줄이 배우는 줄이 된다(그 앞에서 기다려 주고 넘어뜨리지 않는다) */
  isLearning: boolean;
}

/** 첫 줄과, 줄 사이(m) — 빨라질수록 조금 벌린다 */
const FIRST_ROW = 20,
  ROW_GAP = 14,
  ROW_GAP_LATE = 16;
/** 뼈다귀: 처음 자리와 사이(m) */
const FIRST_BONE = 100,
  BONE_GAP = 135;
/** 배우는 줄에 놓는 공(줄마다)과, 그 뒤로 공 하나에 드는 길(m) */
const LESSON_BALLS: readonly number[] = [3, 2, 1, 1],
  METERS_PER_BALL = 36;
const HEAD_START = LESSON_BALLS.reduce((sum, count) => sum + count, 0);
/** 떨어뜨린 공 하나가 뒤로 미는 길과 그 끝(m) */
const METERS_PER_DROP = 6,
  DEBT_MOST = 36;
/** 배우는 줄이 끝나는 자리(m) — 여기까지는 넘어지지 않는다 */
export const LESSON_END = 66;
/** 공 사이(m) */
const BALL_STEP = 1.6;

/** 한 줄의 세 칸(비었으면 null) */
export type Row = readonly (ThingKind | null)[];

// 처음 네 줄은 정해 둔다: 가만히 있어도 공을 줍고, 그다음 비키고, 뛰고, 숙이는 법을 하나씩 몸으로 익힌다
const LESSONS: readonly Row[] = [
  ["stroller", null, null],
  [null, "stroller", null],
  ["bench", "bench", "bench"],
  ["gate", "gate", "gate"],
];
/** 배우는 줄의 공이 놓이는 칸 — 비킨 쪽(오른쪽)으로 이어진다 */
const LESSON_LANES: readonly number[] = [1, 2, 2, 2];

/** 새 길 */
export function createCourse(rand: () => number, isLearning = false): Course {
  const start = { nextId: 1, rowAt: FIRST_ROW, rowIndex: 0, boneAt: FIRST_BONE, out: 0, debt: 0 };
  return { ...start, rand, isLearning };
}

/** s 까지 놓을 수 있는 공의 수 */
export function ballBudget(s: number): number {
  const earned = (s - LESSON_END) / METERS_PER_BALL,
    whole = Math.floor(earned);
  return HEAD_START + Math.max(0, whole);
}

/** 공을 lost 개 떨어뜨렸다: 굴러간 만큼 다음 공이 늦게 나온다(많이 넘어져도 끝없이 밀리지는 않는다) */
export function setBack(course: Course, lost: number) {
  const owed = course.debt + lost * METERS_PER_DROP;
  course.debt = Math.min(DEBT_MOST, owed);
  course.out -= lost;
}

/** 몸으로 막히는 것인가 — 뛰거나 숙여도 못 지나간다 */
export function isBlock(kind: ThingKind | null): boolean {
  return kind === "cart" || kind === "stroller";
}

/** until 까지 길을 놓고, 새로 놓은 것을 돌려준다 */
export function layCourse(course: Course, until: number): Thing[] {
  const laid: Thing[] = [];
  while (course.rowAt < until) layRow(course, laid);
  return laid;
}

/* ─── 내부 ─────────────────────────── */

function layRow(course: Course, out: Thing[]) {
  const { rand, rowIndex, rowAt: s } = course;
  const row = LESSONS[rowIndex] ?? randomRow(rand, s);
  const isLesson = course.isLearning && rowIndex < LESSONS.length;
  row.forEach((kind, lane) => {
    if (!kind) return;
    put(course, out, kind, lane, s);
    if (isLesson) out[out.length - 1].isLesson = true;
  });
  const open = [0, 1, 2].filter((lane) => !isBlock(row[lane]));
  const ballLane = LESSON_LANES[rowIndex] ?? pick(rand, open);
  layBalls(course, out, ballLane, row[ballLane]);
  const progress = s / 500,
    late = Math.min(1, progress),
    gap = ROW_GAP + (ROW_GAP_LATE - ROW_GAP) * late;
  const middle = s + gap / 2;
  layBetween(course, out, middle);
  course.rowAt = s + gap;
  course.rowIndex += 1;
}

// 줄과 줄 사이에는 부딪히지 않는 것만 놓는다
function layBetween(course: Course, out: Thing[], s: number) {
  const { rand } = course;
  const roll = rand(),
    spot = rand() * LANES,
    lane = Math.floor(spot);
  if (s > course.boneAt) {
    course.boneAt += BONE_GAP;
    put(course, out, "bone", lane, s);
    return;
  }
  if (course.rowIndex < LESSONS.length) return;
  if (roll < 0.34) put(course, out, "pigeons", lane, s);
  else if (roll < 0.56) put(course, out, "puddle", lane, s);
}

// 공: 빈 칸은 한 줄로, 벤치 위는 뛰는 호로, 현수막 밑은 낮게 — 놓인 모양이 할 일을 알려 준다
function layBalls(course: Course, out: Thing[], lane: number, over: ThingKind | null) {
  const { rand, rowAt: s } = course;
  const earnedAt = s - course.debt,
    budget = ballBudget(earnedAt),
    spare = budget - course.out;
  const roll = rand() * 3,
    most = LESSON_BALLS[course.rowIndex] ?? 3,
    count = Math.min(most, spare);
  // 마지막 공의 몫이 생긴 뒤로는 모이기를 기다리지 않는다 — 끝이 놓이는 자리가 판마다 같다
  const isLast = budget >= WALKIES_GOAL.count,
    wanted = isLast ? 1 : 1 + Math.floor(roll);
  if (count < wanted && course.rowIndex >= LESSONS.length) return;
  for (let i = 0; i < count; i += 1) {
    const at = s + (i - (count - 1) / 2) * BALL_STEP;
    const offset = (at - s) / BALL_STEP;
    const arc = 1.95 - 0.32 * offset * offset;
    const y = over === "bench" ? arc : over === "gate" ? 0.42 : 0.62;
    put(course, out, "ball", lane, at, y);
    course.out += 1;
  }
}

function put(course: Course, out: Thing[], kind: ThingKind, lane: number, s: number, y = 0) {
  out.push({ id: course.nextId, kind, lane, s, y });
  course.nextId += 1;
}

function pick<T>(rand: () => number, list: readonly T[]): T {
  const spot = rand() * list.length;
  return list[Math.floor(spot)];
}

// 멀리 갈수록 빈 칸이 줄고, 세 칸을 다 막은 벤치·현수막이 는다
function randomRow(rand: () => number, s: number): Row {
  const progress = s / 420,
    level = Math.min(1, progress);
  const section = sectionAt(s);
  const roll = rand();
  const wall = 0.1 + 0.14 * level;
  if (roll < wall) return ["bench", "bench", "bench"];
  if (roll < wall * 2) return ["gate", "gate", "gate"];
  const row: (ThingKind | null)[] = [];
  while (row.length < LANES) {
    const kind = randomKind(rand, section, level);
    row.push(kind);
  }
  // 다 막혔으면 한 칸을 튼다. 처음 얼마간은 그냥 지나갈 빈 칸도 꼭 둔다
  const isShut = row.every(isBlock),
    needsGap = level < 0.45 && row.every((kind) => kind !== null);
  const spot = rand() * LANES,
    openLane = Math.floor(spot);
  if (isShut || needsGap) row[openLane] = null;
  if (!row.some(Boolean)) row[openLane] = blockOf(rand, section);
  return row;
}

function randomKind(rand: () => number, section: Section, level: number): ThingKind | null {
  const roll = rand();
  const empty = 0.46 - 0.24 * level;
  if (roll < empty) return null;
  if (roll < empty + 0.17) return "bench";
  if (roll < empty + 0.32) return "gate";
  return blockOf(rand, section);
}

function blockOf(rand: () => number, section: Section): ThingKind {
  const cart = section === "market" ? 0.85 : 0.3;
  return rand() < cart ? "cart" : "stroller";
}

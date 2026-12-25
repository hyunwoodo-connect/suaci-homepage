import type { Section } from "./rules";
import { LANES, sectionAt } from "./rules";

// 길에 놓는 것. 13m 남짓마다 한 줄(row)을 놓고, 줄마다 지나갈 칸이 하나는 있다.
// 손에 든 공과 길에 놓인 공을 더한 수는 간 거리에 매인 몫(ballBudget)을 넘지 않는다 — 무엇을 해도 스무 번째 공은 480m 앞에
// 나오지 않아 30초 안에 깰 수 없고, 놓치거나 떨어뜨린 만큼은 앞에 다시 놓여 못하는 사람도 끝이 멀어지지 않는다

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
}

/** 첫 줄과, 줄 사이(m) — 빨라질수록 조금 벌린다 */
const FIRST_ROW = 24,
  ROW_GAP = 14,
  ROW_GAP_LATE = 16;
/** 뼈다귀: 처음 자리와 사이(m) */
const FIRST_BONE = 100,
  BONE_GAP = 135;
/** 처음에 미리 주는 공의 몫과, 공 하나에 드는 길(m) */
const HEAD_START = 4,
  METERS_PER_BALL = 30;
/** 공 사이(m) */
const BALL_STEP = 1.6;

/** 한 줄의 세 칸(비었으면 null) */
export type Row = readonly (ThingKind | null)[];

// 처음 세 줄은 정해 둔다: 비키고, 뛰고, 숙이는 법을 하나씩 몸으로 익힌다
const LESSONS: readonly Row[] = [
  [null, "stroller", null],
  ["bench", "bench", "bench"],
  ["gate", "gate", "gate"],
  ["stroller", null, "bench"],
];
/** 첫 두 줄의 공이 놓이는 칸 */
const LESSON_LANES: readonly number[] = [2, 1];

/** 새 길 */
export function createCourse(rand: () => number): Course {
  return { rand, nextId: 1, rowAt: FIRST_ROW, rowIndex: 0, boneAt: FIRST_BONE, out: 0 };
}

/** s 까지 놓을 수 있는 공의 수 */
export function ballBudget(s: number): number {
  const earned = s / METERS_PER_BALL;
  return HEAD_START + Math.floor(earned);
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
  row.forEach((kind, lane) => {
    if (kind) put(course, out, kind, lane, s);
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
  if (course.rowIndex < 2) return;
  if (roll < 0.34) put(course, out, "pigeons", lane, s);
  else if (roll < 0.56) put(course, out, "puddle", lane, s);
}

// 공: 빈 칸은 한 줄로, 벤치 위는 뛰는 호로, 현수막 밑은 낮게 — 놓인 모양이 할 일을 알려 준다
function layBalls(course: Course, out: Thing[], lane: number, over: ThingKind | null) {
  const { rand, rowAt: s } = course;
  const spare = ballBudget(s) - course.out;
  const roll = rand() * 3,
    wanted = 1 + Math.floor(roll),
    count = Math.min(3, spare);
  if (count < wanted && course.rowIndex > 1) return;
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

import { seeded } from "@/lib/game-kit/random";

import { CEIL, FLOOR, STEP, clamp01, lerp } from "./rules";

// 하늘길: 매듭(knot)을 부드럽게 이은 물결 하나와, 그 위에 줄지어 놓인 도장, 길 밖에 뜬 회사의 것들.
// 씨앗이 다르면 길도 다르다 — 판마다 새 길이다. 처음 몇 가락의 차례와 뒤로 갈수록 어려워지는 정도는 같아서 기록은 손이 가른다. 길을 따라가면 아무것에도 부딪히지 않는다

/** 회사에서 날아온 것: 메신저 말풍선 · 서류 뭉치 · 회의 초대 */
export type PestKind = "chat" | "docs" | "invite";

/** 물결의 매듭 — 매듭과 매듭 사이는 느리게 떠나 느리게 닿는 곡선이다 */
export interface Knot {
  x: number;
  y: number;
}

/** 도장 하나 */
export interface Stamp {
  id: number;
  x: number;
  y: number;
  /** 금빛(좁은 길 한가운데나 길 밖에 있다) */
  isGold: boolean;
  /** 길 밖에 있다 — 지나쳐도 놓친 것으로 치지 않는다 */
  isOff: boolean;
}

/** 회사에서 날아온 것 하나 */
export interface Pest {
  id: number;
  x: number;
  y: number;
  kind: PestKind;
}

/** 하늘길 */
export interface Course {
  knots: Knot[];
  stamps: Stamp[];
  pests: Pest[];
  /** 지금까지 놓은 가락의 수 */
  laid: number;
  /** 다음에 놓을 도장의 차례(도장은 STEP 마다 한 칸) */
  cell: number;
  nextId: number;
  rand: () => number;
}

/** 가운데 높이와 길이 닿는 가장 낮은·높은 곳(m) — 바닥·천장을 미끄러지는 손에는 도장이 닿지 않는다 */
export const MID = 4.5;
const LOW = 2,
  HIGH = 7;
/** 첫 도장의 자리(m) — 출발하자마자 코앞에서 잡힌다 */
export const FIRST_STAMP = 1.5;
/** 길 밖에 홀로 뜬 것과 길 사이(m) */
const SOLO_CLEAR = 1.7;
/** 이 가락부터 회사의 것들이 뜬다 — 첫머리는 도장뿐이다 */
const PESTS_FROM = 1;
/** 길 밖의 금빛 도장이 길에서 떨어진 거리와, 그 너머의 것까지의 거리(m) */
const DETOUR_OUT = 2.15,
  DETOUR_GUARD = 1.3;
/** 좁은 길의 평평한 길이(m) */
const GATE_FLAT = 8;
const KINDS: readonly PestKind[] = ["chat", "invite", "docs"];

/** 가락의 생김새 */
type Phrase = "rise" | "wave" | "swoop" | "ripple" | "gate" | "glide";

/** 새 하늘길(첫 가락까지 놓여 있다) */
export function createCourse(seed: number): Course {
  const course: Course = {
    knots: [
      { x: -12, y: MID },
      { x: 0, y: MID },
    ],
    stamps: [],
    pests: [],
    laid: 0,
    cell: 0,
    nextId: 1,
    rand: seeded(seed),
  };
  extendCourse(course, 60);
  return course;
}

/** until(m)까지 길이 놓여 있게 한다 */
export function extendCourse(course: Course, until: number) {
  while (lastKnot(course).x < until) layPhrase(course);
}

/** x 에서의 길의 높이 */
export function pathAt(course: Course, x: number): number {
  const { knots } = course;
  let low = 0,
    high = knots.length - 1;
  if (x <= knots[0].x) return knots[0].y;
  if (x >= knots[high].x) return knots[high].y;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (knots[mid].x <= x) low = mid;
    else high = mid;
  }
  const from = knots[low],
    to = knots[high],
    t = (x - from.x) / (to.x - from.x),
    angle = Math.PI * t,
    eased = (1 - Math.cos(angle)) / 2;
  return lerp(from.y, to.y, eased);
}

/** 가락이 뒤로 갈수록 어려워지는 정도(0..1) */
export function hardness(laid: number): number {
  const grown = (laid - 2) / 13;
  return clamp01(grown);
}

/** 지나간 것을 버린다(끝없이 놀 때 쌓이지 않게) */
export function trimCourse(course: Course, behind: number) {
  const { stamps, pests, knots } = course;
  const isAhead = (it: { x: number }) => it.x >= behind;
  const firstStamp = stamps.findIndex(isAhead),
    firstPest = pests.findIndex(isAhead);
  if (firstStamp > 0) stamps.splice(0, firstStamp);
  if (firstPest > 0) pests.splice(0, firstPest);
  while (knots.length > 3 && knots[1].x < behind) knots.shift();
}

/** (x, y)에서 길까지의 가장 가까운 거리(m) */
export function clearanceOf(course: Course, x: number, y: number): number {
  let nearest = Infinity;
  for (let dx = -3; dx <= 3; dx += 0.25) {
    const at = x + dx,
      gap = pathAt(course, at) - y,
      distance = Math.hypot(dx, gap);
    nearest = Math.min(nearest, distance);
  }
  return nearest;
}

/* ─── 내부 ─────────────────────────── */

function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  return value > high ? high : value;
}

function lastKnot(course: Course): Knot {
  return course.knots[course.knots.length - 1];
}

function layPhrase(course: Course) {
  const index = course.laid,
    hard = hardness(index),
    from = lastKnot(course).x,
    firstKnot = course.knots.length;
  const phrase = phraseAt(index, course.rand);
  let gateAt: number | null = null;
  if (phrase === "rise") layRise(course);
  else if (phrase === "wave") layWave(course, hard);
  else if (phrase === "swoop") laySwoop(course, hard);
  else if (phrase === "ripple") layRipple(course);
  else if (phrase === "glide") layGlide(course);
  else gateAt = layGate(course, hard);
  const until = lastKnot(course).x;
  // 가락 사이에는 도장 한 칸을 비워 숨을 고른다
  const rest = index === 0 ? 0 : STEP;
  const start = from + rest,
    middle = (from + until) / 2;
  const gold = layStamps(course, start, until, gateAt);
  course.laid += 1;
  if (index < PESTS_FROM) return;
  if (gold) layGatePests(course, gold, hard);
  else layCrestPests(course, firstKnot, hard);
  if (phrase === "glide" || phrase === "swoop") layDetour(course, middle);
}

// 처음 다섯은 정해 둔 차례(쉬운 것부터), 그 뒤는 셋에 하나가 좁은 길·여섯에 하나가 쉬어 가는 길
function phraseAt(index: number, rand: () => number): Phrase {
  const opening: readonly Phrase[] = ["rise", "wave", "wave", "gate", "swoop"];
  if (index < opening.length) return opening[index];
  const roll = rand();
  if (index % 3 === 0) return "gate";
  if (index % 6 === 4) return "glide";
  if (roll < 0.45) return "wave";
  return roll < 0.75 ? "swoop" : "ripple";
}

// 매듭 하나를 더 놓는다: 높이가 많이 바뀔수록 멀리 — 길이 비행기가 따라갈 수 있는 것보다 가파르지 않게
function reach(course: Course, y: number, stretch: number, least = 6) {
  const last = lastKnot(course),
    change = y - last.y,
    needed = Math.abs(change) * stretch,
    span = Math.max(least, needed),
    x = last.x + span;
  course.knots.push({ x, y });
}

function hold(course: Course, length: number) {
  const last = lastKnot(course),
    x = last.x + length;
  course.knots.push({ x, y: last.y });
}

/** 높이 1m 를 바꾸는 데 쓰는 거리(m) — 뒤로 갈수록 가팔라진다 */
function stretchOf(hard: number): number {
  return lerp(3.5, 2.8, hard);
}

// 첫 가락: 코앞의 도장 둘, 꾹 누르면 닿는 완만한 오르막, 떼면 닿는 내리막
function layRise(course: Course) {
  hold(course, 4);
  reach(course, 6.2, 5);
  reach(course, 2.8, 3.6);
  reach(course, MID, 4);
}

function layWave(course: Course, hard: number) {
  const { rand } = course;
  const extra = hard > 0.5 ? 1 : 0,
    more = rand() < 0.5 ? 0 : 1,
    beats = 2 + more + extra,
    amp = lerp(1.7, 2.3, hard) * (0.9 + rand() * 0.2),
    // 물결마다 가운데가 조금 다르다 — 한 높이에 머무는 손에는 반쯤만 닿는다
    centre = MID + (rand() - 0.5),
    stretch = stretchOf(hard);
  let side = lastKnot(course).y > centre ? -1 : 1;
  for (let i = 0; i < beats; i += 1) {
    const wanted = centre + side * amp,
      y = clamp(wanted, LOW, HIGH);
    reach(course, y, stretch);
    side = -side;
  }
}

function laySwoop(course: Course, hard: number) {
  const target = lastKnot(course).y > MID ? LOW : HIGH,
    stretch = stretchOf(hard),
    flat = lerp(6, 4, hard);
  reach(course, target, stretch);
  hold(course, flat);
  reach(course, MID, stretch);
}

function layRipple(course: Course) {
  // 잔물결은 가운데가 아니라 위쪽이나 아래쪽에서 친다
  const centre = lastKnot(course).y > MID ? MID + 1.6 : MID - 1.6;
  let side = lastKnot(course).y > centre ? -1 : 1;
  for (let i = 0; i < 4; i += 1) {
    const y = centre + side * 0.7;
    reach(course, y, 3.6, 5.5);
    side = -side;
  }
}

function layGlide(course: Course) {
  const out = 1.4 + course.rand() * 1.1,
    y = lastKnot(course).y > MID ? MID - out : MID + out;
  reach(course, y, 4.5, 14);
}

// 좁은 길: 평평한 길 한가운데를 위아래의 것 둘이 막아선다. 돌려주는 값은 그 한가운데(m)
function layGate(course: Course, hard: number): number {
  // 좁은 길도 가운데를 비켜 난다 — 지난 자리의 반대쪽에
  const out = 1.2 + course.rand() * 1,
    y = lastKnot(course).y > MID ? MID - out : MID + out,
    stretch = stretchOf(hard);
  reach(course, y, stretch);
  const start = lastKnot(course).x;
  hold(course, GATE_FLAT);
  return start + GATE_FLAT / 2;
}

// from..until 에 도장을 줄지어 놓는다. gateAt 에 가장 가까운 칸은 금빛 — 그 도장을 돌려준다
function layStamps(
  course: Course,
  from: number,
  until: number,
  gateAt: number | null,
): Stamp | null {
  let gold: Stamp | null = null;
  for (;;) {
    const x = FIRST_STAMP + course.cell * STEP;
    if (x > until) break;
    course.cell += 1;
    if (x < from) continue;
    const fromGate = gateAt === null ? Infinity : x - gateAt,
      isGold = Math.abs(fromGate) <= STEP / 2 && gold === null,
      y = pathAt(course, x);
    const stamp: Stamp = { id: course.nextId, x, y, isGold, isOff: false };
    course.nextId += 1;
    course.stamps.push(stamp);
    if (isGold) gold = stamp;
  }
  return gold;
}

/** 좁은 길의 반 너비(m, 길에서 것의 가운데까지) — 뒤로 갈수록 좁아진다 */
function gateHalf(hard: number): number {
  return lerp(1.8, 1.42, hard);
}

function layGatePests(course: Course, gold: Stamp, hard: number) {
  const half = gateHalf(hard);
  const above = gold.y + half,
    below = gold.y - half;
  addPest(course, gold.x, above, "chat");
  addPest(course, gold.x, below, "docs");
}

// 물결의 꼭대기·골 바깥에 하나씩: 너무 크게 휘두르는 손이 부딪힌다
function layCrestPests(course: Course, firstKnot: number, hard: number) {
  const { knots, rand } = course;
  const chance = lerp(0.4, 0.85, hard),
    clear = lerp(2.3, SOLO_CLEAR, hard);
  for (let i = firstKnot; i < knots.length - 1; i += 1) {
    const knot = knots[i],
      before = knots[i - 1].y,
      after = knots[i + 1].y;
    const isCrest = knot.y > before && knot.y >= after,
      isTrough = knot.y < before && knot.y <= after;
    if ((!isCrest && !isTrough) || rand() > chance) continue;
    const y = isCrest ? knot.y + clear : knot.y - clear,
      kind = KINDS[course.nextId % KINDS.length];
    if (isRoomy(course, knot.x, y)) addPest(course, knot.x, y, kind);
  }
}

// 길 밖의 금빛 도장: 줄을 잠깐 벗어나야 닿고, 바로 그 너머에 회사의 것이 떠 있다 — 다녀올지는 손이 고른다
function layDetour(course: Course, around: number) {
  const cells = (around - FIRST_STAMP) / STEP,
    cell = Math.round(cells),
    // 도장과 도장 사이에 둔다 — 다녀오는 동안 놓치는 것이 하나뿐이게
    x = FIRST_STAMP + (cell + 0.5) * STEP,
    path = pathAt(course, x),
    side = path > MID ? -1 : 1,
    y = path + side * DETOUR_OUT,
    guard = y + side * DETOUR_GUARD;
  if (guard < FLOOR + 0.7 || guard > CEIL - 0.7) return;
  const gold: Stamp = { id: course.nextId, x, y, isGold: true, isOff: true };
  course.nextId += 1;
  const after = course.stamps.findIndex((stamp) => stamp.x > x),
    at = after < 0 ? course.stamps.length : after;
  course.stamps.splice(at, 0, gold);
  addPest(course, x, guard, "invite");
}

// 하늘 안에 있고 길에서 넉넉히 떨어져 있나
function isRoomy(course: Course, x: number, y: number): boolean {
  if (y < FLOOR + 0.7 || y > CEIL - 0.7) return false;
  return clearanceOf(course, x, y) >= SOLO_CLEAR - 0.01;
}

function addPest(course: Course, x: number, y: number, kind: PestKind) {
  course.pests.push({ id: course.nextId, x, y, kind });
  course.nextId += 1;
}

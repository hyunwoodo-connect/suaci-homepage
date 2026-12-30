import { seeded } from "@/lib/game-kit/random";

import type { Kind } from "./rules";
import {
  BONUS_EVERY,
  BONUS_FIRST,
  BONUS_SECONDS,
  HAZARD_LANE,
  KINDS,
  LANE,
  difficultyAt,
} from "./rules";
import { SUB_EVERY, SUB_TIMES, isBaitClear, isClearOfPath, isFair, pathAt } from "./fair";

// 떨어질 것의 차례를 짠다. 받을 것은 한 줄의 '길'로 놓는다 — 앞의 것을 받고 다음 것까지 걸어갈 수 있는 거리만큼만 옮긴다.
// 피할 것은 그 길에서 떨어진 자리에만 놓는다(길을 따라가면 맞지 않는다). 그리기도 판정도 모른다

/** 떨어질 것 하나: 저금통 높이에 닿는 때(초)와 그 가로 자리(m) */
export interface Drop {
  kind: Kind;
  at: number;
  x: number;
  /** 길 밖에 놓인 덤인가(고지서 곁의 금화·지폐 — 욕심내면 받는다) */
  isBait?: boolean;
}

/** 길 위의 한 점 */
interface Step {
  at: number;
  x: number;
}

/** 짜 둔 차례 */
export interface Course {
  rand: () => number;
  /** 길의 끝: 마지막 받을 것이 닿는 때와 자리 */
  at: number;
  x: number;
  /** 아직 나타나지 않은 것 */
  drops: Drop[];
  /** 지나온 길 — 피할 것을 길에서 떼어 놓는 데 쓴다 */
  trail: Step[];
  lastGold: number;
  lastNote: number;
  lastMagnet: number;
  /** 다음 보너스 타임이 시작할 때와, 짜 둔 보너스 타임의 처음·끝 */
  nextBonusAt: number;
  nextHazardAt: number;
  bonusFrom: number;
  bonusTo: number;
  /** 동전 사이에 곱하는 값(1 = 보통). 이어 받는 사람에게는 판이 줄여 준다 — 잘 받을수록 빨리 쏟아진다 */
  tempo: number;
  lastBait: number;
  /** 길에 놓은 것의 값을 모두 더한 수와, 빠르기를 뺀 시간(초) — 판마다 쏟아지는 양이 같게 쉼을 맞추는 데 쓴다 */
  laid: number;
  beat: number;
  /** 앞의 무늬가 기둥이었나 */
  wasColumn: boolean;
}

/** 동전 사이(초): 처음과 가장 어려울 때 */
const GAP_EASY = 0.74,
  GAP_HARD = 0.53;
/** 한 줄로 흐를 때 동전 하나마다 옮기는 거리(m) */
const STRIDE_EASY = 0.36,
  STRIDE_HARD = 0.95;
/** 지그재그의 폭(m): 처음과 가장 어려울 때 · 건너뛸 때의 가장 짧은 거리(m) */
const ZIGZAG_EASY = 0.5,
  ZIGZAG_HARD = 1.05,
  LEAP_MIN = 1.3;
/** 피할 것이 길에서 떨어져 있어야 하는 거리(m): 처음과 가장 어려울 때 */
const SAFE_EASY = 0.9,
  SAFE_HARD = 0.62;
/** 피할 것 사이(초): 처음과 가장 어려울 때 */
const HAZARD_EVERY_EASY = 1.5,
  HAZARD_EVERY_HARD = 0.5;
/** 금화·지폐·자석이 나오기 시작하는 때와 그 사이(초) */
const GOLD_FROM = 8,
  GOLD_EVERY = 6.5,
  NOTE_FROM = 15,
  NOTE_EVERY = 7.5,
  MAGNET_FROM = 23,
  MAGNET_EVERY = 27;
/** 구독료·축의금이 섞이기 시작하는 때(초) */
const SUB_FROM = 19,
  GIFT_FROM = 29;
/** 보너스 타임의 동전 사이(초)·물결의 폭(m)·한 번 오가는 시간(초) */
const STREAM_GAP = 0.17,
  STREAM_WIDTH = 1.35,
  STREAM_PERIOD = 2.3;
/** 금화는 길에서 벗어난 자리에 온다 — 길이 멈춘 사이(초)에 다녀올 거리(m): 처음과 가장 어려울 때 */
const DASH_PAUSE_EASY = 1.15,
  DASH_PAUSE_HARD = 0.72,
  DASH_EASY = 0.95,
  DASH_HARD = 1.6;
/** 길에 놓이는 양의 예정: 빠르기를 뺀 1초에 이만큼(값), 처음의 느린 몇 초만큼 뒤처져서 */
const PACE = 2.1,
  PACE_LEAD = 8;
/** 무늬 사이의 쉼은 이 사이(초)에서 맞춘다 */
const REST_LEAST = 0.1,
  REST_MOST = 0.75;
/** 건너뛸 때는 동전 사이를 이만큼 늘린다 */
const LEAP_ROOM = 1.35;
/** 덤(길 밖의 금화·지폐): 나오기 시작하는 때·그 사이(초)·길에서 떨어진 거리(m)·그 바깥에 붙는 고지서까지(m) */
const BAIT_FROM = 12,
  BAIT_EVERY = 7,
  BAIT_FAR = 0.85,
  BAIT_EDGE = 0.64,
  BAIT_PAUSE = 0.6;
/** 덤이 놓일 수 있는 가로 끝(±m) — 그 바깥의 고지서가 화면 안에 들게 */
const BAIT_LANE = HAZARD_LANE - BAIT_EDGE;
/** 무늬의 마지막 이만큼(초)에는 피할 것을 놓지 않는다 */
const END_ROOM = 0.3;
/** 길은 이만큼만 기억한다 */
const TRAIL_KEPT = 64;

/** 첫 몇 초는 늘 같다: 오른쪽으로 한 줄, 왼쪽 끝까지 한 줄, 그리고 자리를 뜨면 그 자리에 고지서가 온다 */
const OPENING: readonly Drop[] = [
  { kind: "coin", at: 1.5, x: 0.35 },
  { kind: "coin", at: 1.95, x: 0.7 },
  { kind: "coin", at: 2.4, x: 1.05 },
  { kind: "coin", at: 3.1, x: 0.6 },
  { kind: "coin", at: 3.55, x: 0.2 },
  { kind: "coin", at: 4, x: -0.2 },
  { kind: "coin", at: 4.45, x: -0.6 },
  { kind: "coin", at: 4.9, x: -1 },
  { kind: "coin", at: 5.35, x: -1 },
  { kind: "coin", at: 6.4, x: 0.3 },
  { kind: "bill", at: 6.55, x: -1 },
  { kind: "coin", at: 6.85, x: 0.3 },
];

/** 판의 차례를 처음부터 짠다 */
export function startCourse(seed: number): Course {
  const drops = OPENING.map((drop) => ({ ...drop }));
  const goods = drops.filter((drop) => !KINDS[drop.kind].isBad);
  const last = goods[goods.length - 1];
  return {
    rand: seeded(seed),
    at: last.at,
    x: last.x,
    drops,
    trail: [{ at: 0, x: 0 }, ...goods.map(({ at, x }) => ({ at, x }))],
    lastGold: 0,
    lastNote: 0,
    lastMagnet: 0,
    nextBonusAt: BONUS_FIRST,
    nextHazardAt: 0,
    bonusFrom: -1,
    bonusTo: -1,
    tempo: 1,
    lastBait: 0,
    wasColumn: false,
    laid: goods.length,
    beat: last.at,
  };
}

/** until(초)까지 닿을 것을 짜 둔다 */
export function extendCourse(course: Course, until: number) {
  while (course.at < until) addPhrase(course);
}

/** 아직 나타나지 않은 가장 이른 동전 하나를 금화로 바꾼다(없으면 그대로) */
export function giftGold(course: Course): boolean {
  let next: Drop | null = null;
  for (const drop of course.drops)
    if (drop.kind === "coin" && (!next || drop.at < next.at)) next = drop;
  if (!next) return false;
  next.kind = "gold";
  return true;
}

/* ─── 내부 ─────────────────────────── */

function lerp(from: number, to: number, ratio: number): number {
  return from + (to - from) * ratio;
}

// 받을 것 하나를 길 끝에 잇는다
function addGood(course: Course, kind: Kind, gap: number, dx: number) {
  course.at += gap;
  const wanted = course.x + dx,
    inLane = Math.min(LANE, wanted);
  course.x = Math.max(-LANE, inLane);
  const step = { at: course.at, x: course.x };
  course.laid += KINDS[kind].value;
  course.drops.push({ kind, ...step });
  course.trail.push(step);
  if (course.trail.length > TRAIL_KEPT) course.trail.shift();
}

function addPhrase(course: Course) {
  const from = course.at;
  if (from >= course.nextBonusAt) {
    addStream(course);
    return;
  }
  const baitAt = openBait(course);
  const d = difficultyAt(from);
  const gap = lerp(GAP_EASY, GAP_HARD, d) * course.tempo;
  addPattern(course, gap, d);
  addDash(course, d);
  addSpecial(course, gap);
  addHazards(course, from, d);
  if (baitAt !== null) placeBait(course, baitAt);
  // 숨 돌릴 틈: 여기까지 놓은 양이 예정(PACE)보다 많으면 길게, 적으면 짧게 쉰다 — 어느 판이든 같은 솜씨면 같은 때에 끝나게
  course.beat += (course.at - from) / course.tempo;
  const ahead = course.laid - (PACE * course.beat - PACE_LEAD),
    wanted = lerp(0.6, 0.25, d) + ahead / PACE,
    longest = Math.min(REST_MOST, wanted),
    rest = Math.max(REST_LEAST, longest);
  course.at += rest * course.tempo;
  course.beat += rest;
}

// 동전 몇 개의 무늬 하나: 기둥·한 줄·지그재그·건너뛰기
function addPattern(course: Course, gap: number, d: number) {
  const { rand } = course;
  const pick = rand(),
    extra = rand() * 3,
    count = 3 + Math.floor(extra);
  if (pick > 0.8) {
    addLeap(course, gap);
    // 건너뛴 자리에서도 동전 셋을 서서 받는다
    course.wasColumn = true;
    return;
  }
  // 기둥은 잇달아 오지 않는다 — 길이 한자리에 오래 머물면 서 있기만 하는 사람과 가려낼 수 없다
  const isColumn = pick < 0.24 && !course.wasColumn;
  course.wasColumn = isColumn;
  if (isColumn) {
    const tight = gap * 0.95;
    for (let i = 0; i < count; i += 1) addGood(course, "coin", tight, 0);
    return;
  }
  if (pick < 0.62) {
    const stride = lerp(STRIDE_EASY, STRIDE_HARD, d),
      length = count + 1;
    addSweep(course, gap, stride, length);
    return;
  }
  let side = rand() < 0.5 ? 1 : -1;
  const width = lerp(ZIGZAG_EASY, ZIGZAG_HARD, d);
  for (let i = 0; i < count + 1; i += 1) {
    const dx = side * width;
    addGood(course, "coin", gap, dx);
    side = -side;
  }
}

// 한쪽으로 흐르는 줄 — 벽에 닿으면 돌아온다
function addSweep(course: Course, gap: number, stride: number, count: number) {
  let side = course.x > 0 ? -1 : 1;
  if (Math.abs(course.x) < 0.4 && course.rand() < 0.5) side = -side;
  for (let i = 0; i < count; i += 1) {
    const next = course.x + side * stride;
    if (Math.abs(next) > LANE) side = -side;
    const dx = side * stride;
    addGood(course, "coin", gap, dx);
  }
}

// 반대쪽으로 멀리 건너뛴다(그만큼 틈을 준다)
function addLeap(course: Course, gap: number) {
  const { rand } = course;
  const side = course.x > 0 ? -1 : 1,
    far = side * (0.5 + rand() * 1.05),
    jump = far - course.x,
    reach = Math.abs(jump),
    dx = reach < LEAP_MIN ? side * LEAP_MIN : jump;
  const room = gap * LEAP_ROOM,
    close = gap * 0.9;
  addGood(course, "coin", room, dx);
  addGood(course, "coin", close, 0);
  addGood(course, "coin", close, 0);
}

// 금화: 길이 잠깐 멈춘 사이에 옆으로 다녀와야 받는다. 어려워질수록 멀고 틈이 짧다
function addDash(course: Course, d: number) {
  if (course.at < GOLD_FROM || course.at - course.lastGold < GOLD_EVERY) return;
  const pause = lerp(DASH_PAUSE_EASY, DASH_PAUSE_HARD, d) * course.tempo,
    far = lerp(DASH_EASY, DASH_HARD, d);
  const side = course.x > 0 ? -1 : 1,
    out = side * far,
    half = pause / 2;
  addGood(course, "gold", half, out);
  course.lastGold = course.at;
  addGood(course, "coin", half, -out);
}

// 지폐와 자석은 때가 되면 무늬 끝에 하나씩 붙는다
function addSpecial(course: Course, gap: number) {
  const { rand } = course;
  const side = rand() < 0.5 ? 1 : -1;
  const isMagnetDue =
    course.at > MAGNET_FROM &&
    course.at - course.lastMagnet > MAGNET_EVERY &&
    course.nextBonusAt - course.at > 9;
  if (isMagnetDue) {
    const wait = gap * 1.5,
      dx = side * 0.4;
    addGood(course, "magnet", wait, dx);
    course.lastMagnet = course.at;
    return;
  }
  if (course.at < NOTE_FROM || course.at - course.lastNote < NOTE_EVERY) return;
  const wait = gap * 1.4,
    dx = side * 0.5;
  addGood(course, "note", wait, dx);
  course.lastNote = course.at;
}

// 보너스 타임: 물결치는 한 줄로 동전이 쏟아지고 금화로 끝난다. 피할 것은 없다
function addStream(course: Course) {
  const from = course.at + 0.9,
    laidBefore = course.laid;
  const startRatio = course.x / STREAM_WIDTH,
    capped = Math.min(1, startRatio),
    held = Math.max(-1, capped),
    phase = Math.asin(held);
  const turn = (Math.PI * 2) / STREAM_PERIOD,
    fits = BONUS_SECONDS / STREAM_GAP,
    count = Math.floor(fits);
  course.bonusFrom = from - 0.6;
  for (let i = 0; i < count; i += 1) {
    const at = from + i * STREAM_GAP,
      angle = phase + turn * (at - from),
      x = Math.sin(angle) * STREAM_WIDTH;
    const kind = i === count - 1 ? "gold" : "coin";
    const gap = at - course.at,
      dx = x - course.x;
    addGood(course, kind, gap, dx);
  }
  course.lastGold = course.at;
  course.bonusTo = course.at;
  course.nextBonusAt += BONUS_EVERY;
  course.at += 0.5;
  // 보너스는 덤이다 — 쉼을 맞추는 셈에는 넣지 않는다
  course.laid = laidBefore;
}

// 이 무늬 사이에 피할 것을 놓는다 — 어려워질수록 촘촘히
function addHazards(course: Course, from: number, d: number) {
  const { rand } = course;
  const every = lerp(HAZARD_EVERY_EASY, HAZARD_EVERY_HARD, d);
  const earliest = from + 0.2;
  let at = Math.max(earliest, course.nextHazardAt);
  // 무늬의 끝자락은 비운다 — 다음 무늬가 어디서 시작할지 아직 모른다
  while (at <= course.at - END_ROOM) {
    addHazard(course, at, d);
    at += every * (0.7 + rand() * 0.6);
  }
  course.nextHazardAt = at;
}

// 덤: 무늬에 들어가기 전에 길이 잠깐 멈추고(BAIT_PAUSE), 그 한가운데 때에 길 옆으로 금화나 지폐가, 그 바깥에 고지서가 떨어진다.
// 다녀올 틈은 이어 받아 빨라진 판에서도 줄지 않는다 — 사람 손으로도 받을 수 있어야 덤이다. 욕심이 지나치면 고지서다.
// 틈만 먼저 열고(덤이 떨어질 때를 돌려준다, 아니면 null), 자리는 다음 무늬를 놓은 뒤에 고른다(placeBait)
function openBait(course: Course): number | null {
  const from = course.at,
    at = from + BAIT_PAUSE / 2;
  if (from < BAIT_FROM || from - course.lastBait < BAIT_EVERY) return null;
  if (!isBaitClear(course, at)) return null;
  course.lastBait = at;
  course.at += BAIT_PAUSE;
  // 틈이 끝날 때까지 길은 제자리다
  course.trail.push({ at: course.at, x: course.x });
  return at;
}

// 덤과 고지서를 놓는다. 다음 동전으로 가는 길목을 피해, 고지서가 길에서 넉넉히 떨어지는 쪽에만
function placeBait(course: Course, at: number) {
  const { rand } = course;
  const path = pathAt(course, at),
    leave = at + BAIT_PAUSE / 2,
    rejoin = at + BAIT_PAUSE,
    after = pathAt(course, rejoin),
    away = after > path ? -1 : 1,
    kind = rand() < 0.5 ? "gold" : "note";
  for (const side of [away, -away]) {
    const x = path + side * BAIT_FAR,
      edge = x + side * BAIT_EDGE;
    // 틈이 끝나기 전에 다음 동전 밑으로 미리 가 있는 사람도 있다 — 그 길목까지 본다
    const isOpen =
      isClearOfPath(course, at, edge, SAFE_HARD) && isClearOfPath(course, leave, edge, SAFE_HARD);
    if (Math.abs(x) > BAIT_LANE || !isOpen) continue;
    course.drops.push({ kind, at, x, isBait: true }, { kind: "bill", at, x: edge });
    return;
  }
}

function addHazard(course: Course, at: number, d: number) {
  const { rand } = course;
  const safe = lerp(SAFE_EASY, SAFE_HARD, d);
  const kind = pickHazard(course, at);
  const times = kind === "sub" ? SUB_TIMES : 1;
  const leftAt = at - lerp(0.8, 0.45, d);
  const here = pathAt(course, at),
    left = pathAt(course, leftAt);
  const side = rand() < 0.5 ? 1 : -1,
    away = safe + 0.03 + rand() * 0.35;
  // 방금 떠난 자리(늑장 부리면 맞는다) → 길의 옆(지나치면 맞는다) → 아무 데나(헤매면 맞는다) 차례로 놓아 본다
  const roam = (): number => (rand() * 2 - 1) * HAZARD_LANE;
  const spots = [left, here + side * away, here - side * away, roam(), roam(), roam()];
  for (const x of spots) {
    if (!isFair(course, kind, at, x, safe)) continue;
    for (let i = 0; i < times; i += 1) {
      const drop: Drop = { kind, at: at + i * SUB_EVERY, x };
      course.drops.push(drop);
    }
    return;
  }
}

function pickHazard(course: Course, at: number): Kind {
  const pick = course.rand();
  const hasRoomForSub = at + SUB_EVERY * (SUB_TIMES - 1) <= course.at - END_ROOM;
  if (at > SUB_FROM && hasRoomForSub && pick < 0.3) return "sub";
  if (at > GIFT_FROM && pick > 0.7) return "gift";
  return "bill";
}

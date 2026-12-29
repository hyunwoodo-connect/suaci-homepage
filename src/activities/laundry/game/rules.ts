// 빨래 끝의 판정: 갠 빨래 탑을 안고 복도를 걸어 옷장까지 다섯 번 나른다.
// 탑은 가만두면 옆으로 기울어 넘어간다 — 기우는 반대로 밀어 세운다. 곧게 오래 들수록 신이 나 걸음이 빨라지고 기록이 줄어든다

/** 날라야 하는 탑의 수 */
export const TRIPS = 5;
/** 빨래방에서 옷장까지(m) */
export const HALL = 11;
/** 복도 가운데 러그: 탑을 가눈 채(STEADY 안쪽) 밟으면 그 뒤로는 엎어도 여기서 다시 든다.
 * 넘어가는 탑에 끌려 지나친 것은 치지 않는다 — 가만히 있거나 마구 흔들어서는 러그를 얻지 못한다 */
export const RUG = 5.5;
const STEADY = { lean: 0.28, spin: 0.4 } as const;
/** 이만큼 기울면 엎는다(rad) */
export const FALL = 0.62;
/** 탑마다 쌓인 빨래의 수 */
export const PILE = [3, 4, 5, 6, 8] as const;
/** 탑마다 기우는 빠르기(1/s) — 기운 만큼 더 빨리 기운다. 높을수록 금방 넘어간다 */
const TIP = [0.8, 1, 1.2, 1.4, 1.7] as const;
/** 탑마다 저절로 흔들리는 세기(rad/s) */
const SWAY = [0.05, 0.14, 0.2, 0.26, 0.32] as const;
/** 끝까지 밀었을 때 탑이 서는 빠르기(rad/s) — 관성은 없다: 민 만큼 바로 선다(늦게 보는 손도 가눌 수 있게) */
const PUSH = 1.5;
/** 걸음(m/s): 처음에는 STRIDE, 탑을 곧게(CALM 안쪽) 들고 있으면 신이 나서 RUSH 만큼 더 빨라진다.
 * 기울면 신이 식고 걸음도 느려진다. 신이 날수록 탑은 더 흔들린다 — 빨리 가려면 더 잘 가눠야 한다 */
const STRIDE = 1,
  RUSH = 0.95,
  CREEP = 0.4;
const CALM = 0.2,
  ZEST_UP = 0.45,
  ZEST_DOWN = 1.3,
  ZEST_SWAY = 0.5;
/** 같은 탑을 엎을 때마다 흔들림·걸림돌·기우는 빠르기가 이만큼 약해진다(서툰 손도 끝은 본다) — 흔들림은 MERCY_FLOOR,
 * 기우는 빠르기는 첫 탑의 것 아래로는 안 내려간다: 아무리 엎어도 가만두면 넘어간다 */
const MERCY = 0.75,
  MERCY_FLOOR = 0.25;
/** 엎은 뒤 다시 개는 시간, 옷장에 넣는 시간(초) */
export const REFOLD = 2.2,
  STOW = 1.2;
/** 다시 들 때 탑이 살짝 기운 채 시작한다(rad) — 가만두면 반드시 넘어간다 */
const START_LEAN = 0.12;
/** 탑을 든 직후 이만큼은 탑이 가만히 있는다(초) — 손이 자리를 잡을 틈 */
export const SETTLE = 0.7;

/** 길에 놓인 것: 밟으면 휘청하는 장난감, 다리에 몸을 비비는 고양이. side 쪽에서 걸려 탑이 반대쪽으로 쏠린다(-1 왼쪽, 1 오른쪽) */
export interface Bump {
  at: number;
  kind: "toy" | "cat";
  side: -1 | 1;
}

/** 탑마다 길에 놓인 것(늘 같은 자리 — 기록을 다투므로) */
export const BUMPS: readonly (readonly Bump[])[] = [
  [],
  [{ at: 7.6, kind: "toy", side: -1 }],
  [
    { at: 3.4, kind: "cat", side: 1 },
    { at: 8.2, kind: "toy", side: 1 },
  ],
  [
    { at: 2.8, kind: "toy", side: -1 },
    { at: 6.6, kind: "cat", side: -1 },
    { at: 9.2, kind: "toy", side: 1 },
  ],
  [
    { at: 2.4, kind: "cat", side: 1 },
    { at: 4.6, kind: "toy", side: -1 },
    { at: 7.2, kind: "toy", side: 1 },
    { at: 9.4, kind: "cat", side: -1 },
  ],
];
/** 걸렸을 때 탑이 쏠리는 각(rad) */
const KICK = { toy: 0.2, cat: 0.17 } as const;

/** 판의 단계: 첫 손길을 기다림 · 걷는 중 · 엎어서 다시 개는 중 · 옷장에 넣는 중 · 다 날랐다 */
export type Phase = "ready" | "walk" | "spill" | "stow" | "done";

/** 한 판 */
export interface Round {
  phase: Phase;
  /** 지금 나르는 탑(0부터) */
  trip: number;
  /** 복도를 걸어온 거리(m) */
  dist: number;
  /** 탑이 기운 각(rad, +가 화면 오른쪽)과 그 빠르기 */
  lean: number;
  spin: number;
  /** 시계(초) — 첫 손길부터 */
  time: number;
  /** 지금 단계에 들어선 뒤(초) */
  since: number;
  /** 이번 탑에서 이미 지난 걸림돌의 수 */
  passed: number;
  /** 엎은 횟수(판 전체)와 이번 탑에서 엎은 횟수 */
  spills: number;
  tripSpills: number;
  /** 이번 탑에서 러그를 얻었는가 */
  hasRug: boolean;
  /** 이 판에서 한 번이라도 밀어 봤는가 — 첫 탑은 밀어 보기 전에는 걷지도 기울지도 않는다 */
  hasPushed: boolean;
  /** 신이 난 정도(0..1)와 지금 걸음(m/s) */
  zest: number;
  pace: number;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "bump"; kind: Bump["kind"]; side: Bump["side"] }
  | { type: "rug" }
  | { type: "spill" }
  | { type: "refolded" }
  | { type: "arrive"; trip: number; isClean: boolean }
  | { type: "next"; trip: number }
  | { type: "clear"; seconds: number };

/** 새 판 */
export function newRound(): Round {
  return {
    phase: "ready",
    trip: 0,
    dist: 0,
    lean: START_LEAN,
    spin: 0,
    time: 0,
    since: 0,
    passed: 0,
    spills: 0,
    tripSpills: 0,
    hasRug: false,
    hasPushed: false,
    zest: 0,
    pace: 0,
  };
}

/** 한 걸음 나아간다. push: 손이 미는 쪽과 세기(-1..1, +가 오른쪽) */
export function stepRound(round: Round, dt: number, push: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.phase === "ready" || round.phase === "done") return events;
  round.time += dt;
  if (push !== 0) round.hasPushed = true;
  // 첫 탑: 손가락을 옮겨 보기 전에는 기운 채 서서 기다린다(첫 10초에 엎지 않게)
  if (round.trip === 0 && !round.hasPushed) return events;
  round.since += dt;
  if (round.phase === "walk") walk(round, dt, push, events);
  else if (round.phase === "spill") refold(round, events);
  else stow(round, events);
  return events;
}

/** 첫 손길: 시계를 켠다 */
export function begin(round: Round) {
  if (round.phase !== "ready") return;
  round.phase = "walk";
  round.since = 0;
}

/** 목표 없이 계속 논다: 마지막 탑을 끝없이 나른다 */
export function keepGoing(round: Round) {
  round.phase = "walk";
  round.trip = TRIPS - 1;
  round.tripSpills = 0;
  round.hasRug = false;
  lift(round, 0);
}

/* ─── 내부 ─────────────────────────── */

function walk(round: Round, dt: number, push: number, events: RoundEvent[]) {
  const { trip } = round;
  const hand = Math.min(1, push),
    force = Math.max(-1, hand) * PUSH;
  // 저절로 흔들린다: 느린 두 물결을 겹친다(시계에 묶여 있어 같은 손이면 같은 판이 된다)
  const slowPhase = round.time * 1.9 + trip * 1.3,
    quickPhase = round.time * 3.7 + trip * 2.1;
  const slow = Math.sin(slowPhase),
    quick = Math.sin(quickPhase),
    lively = 1 + round.zest * ZEST_SWAY,
    sway = (slow * 0.65 + quick * 0.35) * SWAY[trip] * lively;
  const calm = Math.max(MERCY_FLOOR, MERCY ** round.tripSpills);
  const isSettling = round.since < SETTLE;
  const eased = TIP[trip] * MERCY ** round.tripSpills,
    tip = Math.max(TIP[0], eased);
  round.spin = isSettling ? 0 : tip * round.lean + sway * calm + force;
  round.lean += round.spin * dt;
  const isCalm = Math.abs(round.lean) < CALM && !isSettling,
    gain = isCalm ? ZEST_UP : -ZEST_DOWN,
    zest = round.zest + gain * dt;
  const capped = Math.min(1, zest);
  round.zest = Math.max(0, capped);
  const tilt = Math.abs(round.lean) / FALL,
    eager = STRIDE + round.zest * RUSH - tilt * tilt * (STRIDE - CREEP);
  round.pace = Math.max(CREEP, eager);
  round.dist += round.pace * dt;
  const bumps = BUMPS[trip];
  while (round.passed < bumps.length && round.dist >= bumps[round.passed].at) {
    const { kind, side } = bumps[round.passed];
    round.lean -= side * KICK[kind] * calm;
    round.passed += 1;
    events.push({ type: "bump", kind, side });
  }
  const isSteady = Math.abs(round.lean) < STEADY.lean && Math.abs(round.spin) < STEADY.spin;
  if (!round.hasRug && round.dist >= RUG && isSteady) {
    round.hasRug = true;
    events.push({ type: "rug" });
  }
  if (Math.abs(round.lean) >= FALL) {
    round.phase = "spill";
    round.since = 0;
    round.spills += 1;
    round.tripSpills += 1;
    round.pace = 0;
    events.push({ type: "spill" });
    return;
  }
  if (round.dist < HALL) return;
  round.dist = HALL;
  round.phase = "stow";
  round.since = 0;
  round.pace = 0;
  events.push({ type: "arrive", trip, isClean: round.tripSpills === 0 });
}

function refold(round: Round, events: RoundEvent[]) {
  if (round.since < REFOLD) return;
  round.phase = "walk";
  const from = round.hasRug ? RUG : 0;
  lift(round, from);
  events.push({ type: "refolded" });
}

function stow(round: Round, events: RoundEvent[]) {
  if (round.since < STOW) return;
  if (round.trip + 1 >= TRIPS) {
    round.phase = "done";
    events.push({ type: "clear", seconds: round.time });
    return;
  }
  round.trip += 1;
  round.phase = "walk";
  round.tripSpills = 0;
  round.hasRug = false;
  lift(round, 0);
  events.push({ type: "next", trip: round.trip });
}

/** 탑을 다시 든다: from 에서, 살짝 기운 채(엎을 때마다 반대쪽으로) */
function lift(round: Round, from: number) {
  const side = (round.spills + round.trip) % 2 === 0 ? 1 : -1;
  round.dist = from;
  round.lean = START_LEAN * side;
  round.spin = 0;
  round.since = 0;
  round.zest = 0;
  round.pace = 0;
  round.passed = BUMPS[round.trip].filter((bump) => bump.at < from).length;
}

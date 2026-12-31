import type { Day, Spot } from "./course";
import { PLANNED_WEEKS, WEEKEND, buildWeek, centreOf } from "./course";
import type { Jump } from "./jump";
import { HOP_HOLD, aimJump, autoJump, holdFor } from "./jump";

// 한 판의 판정: 누르면 힘을 모으고 떼면 뛴다. 보이기(그리기·소리)는 모른다 — 무슨 일이 일어났는지는 일(RoundEvent)로 돌려준다.
// 어디에 닿을지는 뛰는 순간에 정해진다(움직이는 칸은 닿을 때의 자리로 잰다)

/** 한가운데 셋을 이으면 연차 — 다음 칸까지 저절로 간다 */
export const LEAVE_COMBO = 3;
/** 가운데에서 이만큼(m) 안이면 한가운데 */
const PERFECT_REACH = 0.15;
/** 월요일에 서 있으면 이 시간(초) 만에 다 가라앉는다. 손을 익히는 첫 주의 월요일만은 가만히 있는다 */
export const SINK_SECONDS = 7;
/** 주말에 닿으면 이만큼(초)은 논다. 아무리 잘해도 30초 안에 네 주를 못 건너게 하는 몫이기도 하다 */
export const REST_SECONDS = 1.9;
/** 떨어져 사라지기까지와, 떠나온 칸에서 다시 솟기까지(초) */
export const FALL_SECONDS = 0.95,
  BACK_SECONDS = 0.45;
/** 저절로 뛰기 전에 눌리는 시간(초) */
const SPRING_SECONDS = 0.16;
/** 앞에 늘 이만큼의 칸은 놓아 둔다 — 화면은 다음다음 주까지 미리 짓고, 섬은 그다음 월요일이 어느 쪽인지 안다 */
const DAYS_AHEAD = 20;

/** 서서 기다리기 · 튕겨 나갈 채비 · 공중 · 주말에 놀기 · 떨어지기 · 떠나온 칸에서 솟기 · 다 깼다 */
export type Mode = "stand" | "spring" | "air" | "rest" | "fall" | "back" | "done";

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "charge" | "back" | "weekend" | "clear" | "skipMonday" | "leave" | "holiday" }
  /** 뛰었다. isAuto: 연차·공휴일로 저절로 */
  | { type: "jump"; isAuto: boolean }
  /** 닿았다. isMoved: 다른 칸으로 옮겼다 · combo: 이어진 한가운데의 수(아니면 0) */
  | { type: "land"; isMoved: boolean; combo: number }
  /** 떨어졌다. 닿으려던 요일(가라앉았으면 월요일) */
  | { type: "fall"; weekday: number };

/** 한 판의 지금 */
export interface Round {
  /** 판의 씨앗 */
  seed: number;
  readonly days: Day[];
  /** 서 있는(뛰는 중이면 떠나온) 칸의 차례 */
  at: number;
  pos: Spot;
  mode: Mode;
  /** 판의 시각과, 이 상태로 지난 시간(초) */
  time: number;
  modeTime: number;
  isHeld: boolean;
  /** 힘을 모은 시간(초). 모으지 않으면 null */
  charge: number | null;
  combo: number;
  jump: Jump | null;
  /** 월요일이 가라앉은 정도(0..1) */
  sunk: number;
  weekends: number;
  /** 건너뛴 월요일의 수 */
  skipped: number;
  /** 떨어지면 돌아갈 자리 — 마지막으로 닿아 선 그 자리 */
  ledge: Spot;
  /** 이만큼의 주말에 닿으면 깬다(계속 놀기는 Infinity) */
  goal: number;
}

/** 첫 월요일에 선다. seed: 판의 씨앗(0 이면 설계 그대로) */
export function startRound(goal: number = PLANNED_WEEKS, seed = 0): Round {
  const round: Round = {
    seed,
    days: buildWeek(0, null, seed),
    at: 0,
    pos: { x: 0, z: 0 },
    mode: "stand",
    time: 0,
    modeTime: 0,
    isHeld: false,
    charge: null,
    combo: 0,
    jump: null,
    sunk: 0,
    weekends: 0,
    skipped: 0,
    ledge: { x: 0, z: 0 },
    goal,
  };
  layAhead(round);
  return round;
}

/** 누른다. 공중에서 미리 눌러 두면 닿는 순간부터 모은다 */
export function press(round: Round) {
  round.isHeld = true;
}

/** 뗀다 — 모으고 있었으면 뛴다 */
export function release(round: Round): RoundEvent[] {
  round.isHeld = false;
  const { charge } = round;
  round.charge = null;
  if (charge === null || round.mode !== "stand") return [];
  const jump = aimOf(round, charge);
  return [takeOff(round, jump)];
}

/** 지금 떼면 어떻게 뛰나. 판의 첫 뜀만은 모자라거나 넘쳐도 다음 칸 안에 닿는다 — 처음 누른 손이 곧 첫 성공이게 */
export function aimOf(round: Round, charge: number): Jump {
  if (round.at > 0 || charge < HOP_HOLD) return aimJump(round, charge);
  const next = round.days[1];
  const dx = next.x - round.pos.x,
    dz = next.z - round.pos.z,
    away = Math.hypot(dx, dz);
  const near = away - next.half,
    far = away + next.half;
  const least = holdFor(near),
    most = holdFor(far);
  const longEnough = Math.max(least, charge),
    hold = Math.min(most, longEnough);
  return aimJump(round, hold);
}

/** 모으던 힘을 버린다(화면을 떠났다, 손짓을 빼앗겼다) */
export function cancel(round: Round) {
  round.isHeld = false;
  round.charge = null;
}

/** 깬 자리에서 목표 없이 이어 간다 */
export function goOn(round: Round) {
  round.goal = Infinity;
  if (round.mode === "done") go(round, "stand");
}

/** 지금 몇 번째 주에 있나(0부터) */
export function currentWeek(round: Round): number {
  return round.days[round.at].week;
}

/** 한 걸음(dt 초): 상태를 고치고, 그사이 일어난 일을 돌려준다 */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  round.time += dt;
  round.modeTime += dt;
  if (round.mode === "stand") stand(round, dt, events);
  else if (round.mode === "air") fly(round, events);
  else if (round.mode === "spring") spring(round, events);
  else if (round.mode === "fall" && round.modeTime >= FALL_SECONDS) comeBack(round, events);
  else if (round.mode === "back" && round.modeTime >= BACK_SECONDS) go(round, "stand");
  else if (round.mode === "rest" && round.modeTime >= REST_SECONDS) go(round, "stand");
  return events;
}

/* ─── 내부 ─────────────────────────── */

function go(round: Round, mode: Mode) {
  round.mode = mode;
  round.modeTime = 0;
}

function layAhead(round: Round) {
  const { days } = round;
  while (days.length - round.at <= DAYS_AHEAD) {
    const last = days[days.length - 1];
    const nextWeek = last.week + 1,
      next = buildWeek(nextWeek, last, round.seed);
    days.push(...next);
  }
}

function stand(round: Round, dt: number, events: RoundEvent[]) {
  const day = round.days[round.at];
  if (day.kind === "monday" && day.week > 0) {
    round.sunk += dt / SINK_SECONDS;
    if (round.sunk >= 1) {
      round.sunk = 1;
      drop(round, day.weekday, events);
      return;
    }
  }
  if (!round.isHeld) return;
  if (round.charge === null) {
    round.charge = 0;
    events.push({ type: "charge" });
  }
  round.charge += dt;
}

function takeOff(round: Round, jump: Jump): RoundEvent {
  round.jump = jump;
  go(round, "air");
  return { type: "jump", isAuto: jump.isAuto };
}

function fly(round: Round, events: RoundEvent[]) {
  const { jump } = round;
  if (!jump || round.modeTime < jump.seconds) return;
  round.jump = null;
  round.pos.x = jump.to.x;
  round.pos.z = jump.to.z;
  if (jump.landsOn === null) {
    const aimed = round.days[jump.aimedAt];
    drop(round, aimed.weekday, events);
    return;
  }
  if (jump.landsOn === round.at) {
    go(round, "stand");
    events.push({ type: "land", isMoved: false, combo: 0 });
    return;
  }
  land(round, jump.landsOn, jump.isAuto, events);
}

function land(round: Round, at: number, isAuto: boolean, events: RoundEvent[]) {
  const hasSkipped = at - round.at > 1;
  const day = round.days[at];
  day.stoppedAt = round.time;
  round.at = at;
  round.ledge.x = round.pos.x;
  round.ledge.z = round.pos.z;
  round.sunk = 0;
  layAhead(round);
  if (day.weekday === WEEKEND) {
    events.push({ type: "land", isMoved: true, combo: 0 });
    reachWeekend(round, events);
    return;
  }
  const centre = centreOf(day, round.time);
  const dx = round.pos.x - centre.x,
    dz = round.pos.z - centre.z,
    off = Math.hypot(dx, dz);
  const isPerfect = !isAuto && off <= PERFECT_REACH;
  // 저절로 간 칸은 이어진 수를 늘리지도 끊지도 않는다
  if (!isAuto) round.combo = isPerfect ? round.combo + 1 : 0;
  const combo = isPerfect ? round.combo : 0;
  events.push({ type: "land", isMoved: true, combo });
  if (hasSkipped) {
    round.skipped += 1;
    events.push({ type: "skipMonday" });
  }
  if (day.kind === "holiday") {
    events.push({ type: "holiday" });
    go(round, "spring");
  } else if (round.combo >= LEAVE_COMBO) {
    round.combo = 0;
    events.push({ type: "leave" });
    go(round, "spring");
  } else go(round, "stand");
}

function reachWeekend(round: Round, events: RoundEvent[]) {
  round.weekends += 1;
  events.push({ type: "weekend" });
  if (round.weekends < round.goal) {
    go(round, "rest");
    return;
  }
  go(round, "done");
  events.push({ type: "clear" });
}

function spring(round: Round, events: RoundEvent[]) {
  if (round.modeTime < SPRING_SECONDS) return;
  const jump = autoJump(round);
  const event = takeOff(round, jump);
  events.push(event);
}

function drop(round: Round, weekday: number, events: RoundEvent[]) {
  round.combo = 0;
  round.charge = null;
  go(round, "fall");
  events.push({ type: "fall", weekday });
}

// 마지막으로 섰던 자리로 돌아간다(가라앉은 월요일은 그 월요일로) — 한 번의 실수가 한 칸의 값만 치르게
function comeBack(round: Round, events: RoundEvent[]) {
  round.pos.x = round.ledge.x;
  round.pos.z = round.ledge.z;
  round.sunk = 0;
  go(round, "back");
  events.push({ type: "back" });
}

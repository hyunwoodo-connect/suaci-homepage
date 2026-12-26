import type { Throw } from "./flick";
import { launch } from "./flick";
import type { Ball, FlightEvent, Target } from "./flight";
import { FLIGHT_STEP, RIM_RADIUS, stepBall } from "./flight";
import type { Spot } from "./stages";
import { spotAt } from "./stages";

// 한 판의 판정: 종이를 구긴다(fetch) → 겨눈다(aim) → 난다(fly) → 들어가면 잠깐 기뻐하고(score) 통이 옮겨 가고,
// 두 골마다 새 보고서가 반려되어 온다(shift). 빗나가면 벌은 시간뿐 — 바로 다음 종이를 구긴다.
// 화면은 모른다. 한 판이 30초 아래로는 끝나지 않는 것은 여기 적힌 시간들이 지킨다(round.test)

/** 다음 종이를 구겨 쥐기까지(초) */
export const FETCH_SECONDS = 0.45;
/** 골이 들어간 뒤 기뻐하는 틈(초) */
export const SCORE_SECONDS = 0.35;
/** 새 보고서가 반려되어 오는 동안(초) — 선풍기·로봇청소기·고양이가 이때 들어온다 */
export const SHIFT_SECONDS = 1.6;
/** 통이 새 자리로 옮겨 가는 시간(초) */
const SLIDE_SECONDS = 0.6;
/** 로봇청소기의 높이(m) */
export const ROBOT_HEIGHT = 0.1;
/** 고양이가 통 밖에 있는 시간·들어앉아 있는 시간·들어가기 전에 엉덩이를 흔드는 시간(초) */
const CAT_AWAY = 2.7,
  CAT_INSIDE = 1.6;
/** 고양이가 뛰어들기 전에 엉덩이를 흔드는 시간(초) — 이게 예고다 */
export const CAT_WARNING = 0.7;
/** 이 시간이 지나도 떨어지지 않은 뭉치는 빗나간 것이다(초) */
const FLIGHT_LIMIT = 6;
/** 테두리에서 이만큼 안쪽으로 지나갔으면 '아깝다'(m) */
const NEAR_MARGIN = 0.32;

/** 무엇을 하는 중 */
export type Phase = "ready" | "fetch" | "aim" | "fly" | "score" | "shift" | "done";

/** 골이 들어간 모양: 깨끗하게 · 테두리 맞고 · 벽 맞고 */
export type GoalStyle = "clean" | "rim" | "bank";

/** 한 걸음에 일어난 일 */
export type RoundEvent =
  | { type: "throw" }
  | { type: "ready" }
  | { type: "bump"; what: Exclude<FlightEvent, "goal" | "floor"> }
  | { type: "goal"; ball: Ball; style: GoalStyle; combo: number }
  | { type: "miss"; ball: Ball; isNear: boolean }
  | { type: "move"; isNewReport: boolean }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  phase: Phase;
  /** 이 상태로 지난 시간(초) */
  phaseTime: number;
  /** 넣어야 할 골의 수. null 이면 끝없이(계속 놀기) */
  goal: number | null;
  made: number;
  /** 지금 자리의 번호와 그 자리 */
  at: number;
  spot: Spot;
  /** 이 자리가 된 뒤 지난 시간(초) — 로봇청소기와 고양이의 박자 */
  spotTime: number;
  /** 통이 옮겨 오기 시작한 자리 */
  from: Target;
  /** 통의 지금 자리 */
  target: Target;
  ball: Ball | null;
  /** 아직 던질 수 없을 때 받아 둔 손짓 — 쥐자마자 던진다 */
  queued: Throw | null;
  throws: number;
  misses: number;
  combo: number;
  bestCombo: number;
  catHits: number;
  /** 고정된 걸음으로 나누고 남은 시간(초) */
  carry: number;
}

/** 새 판. first: 처음 놓일 자리의 번호(계속 놀기는 목표 뒤부터) */
export function startRound(goal: number | null, first = 0): Round {
  const spot = spotAt(first),
    target = restingAt(spot);
  return {
    phase: "ready",
    phaseTime: 0,
    goal,
    made: 0,
    at: first,
    spot,
    spotTime: SLIDE_SECONDS,
    from: { ...target },
    target,
    ball: null,
    queued: null,
    throws: 0,
    misses: 0,
    combo: 0,
    bestCombo: 0,
    catHits: 0,
    carry: 0,
  };
}

/** 첫 손길: 겨눌 수 있게 된다(시계는 게임이 켠다) */
export function beginRound(round: Round) {
  if (round.phase === "ready") round.phase = "aim";
}

/** dt 만큼 나아간다. input: 이번에 들어온 던지기(없으면 null) */
export function stepRound(round: Round, dt: number, input: Throw | null): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.phase === "done") return events;
  if (round.phase === "ready" && input) round.phase = "aim";
  if (round.phase === "ready") return events;
  round.phaseTime += dt;
  round.spotTime += dt;
  placeTarget(round);
  if (input) round.queued = input;
  if (round.phase === "fetch" && round.phaseTime >= FETCH_SECONDS) {
    enter(round, "aim");
    events.push({ type: "ready" });
  }
  if (round.phase === "aim" && round.queued) toss(round, round.queued, events);
  else if (round.phase === "fly") fly(round, dt, events);
  else if (round.phase === "score" && round.phaseTime >= SCORE_SECONDS) moveOn(round, events);
  else if (round.phase === "shift" && round.phaseTime >= SHIFT_SECONDS) enter(round, "fetch");
  return events;
}

/** 고양이가 지금 무엇을 하나: 밖 · 뛰어들 참(예고) · 통 안. t 는 그 상태로 지난 시간(초) */
export function catAct(spot: Spot, spotTime: number): { act: "away" | "warn" | "in"; t: number } {
  if (!spot.hasCat) return { act: "away", t: spotTime };
  const beat = spotTime % (CAT_AWAY + CAT_INSIDE);
  if (beat >= CAT_AWAY) return { act: "in", t: beat - CAT_AWAY };
  const warnFrom = CAT_AWAY - CAT_WARNING;
  if (beat >= warnFrom) return { act: "warn", t: beat - warnFrom };
  return { act: "away", t: beat };
}

/* ─── 내부 ─────────────────────────── */

function enter(round: Round, phase: Phase) {
  round.phase = phase;
  round.phaseTime = 0;
}

function toss(round: Round, input: Throw, events: RoundEvent[]) {
  round.queued = null;
  round.ball = launch(input);
  round.throws += 1;
  round.carry = 0;
  enter(round, "fly");
  events.push({ type: "throw" });
}

const flightEvents: FlightEvent[] = [];

function fly(round: Round, dt: number, events: RoundEvent[]) {
  const { ball } = round;
  if (!ball) return;
  round.carry += dt;
  while (round.carry >= FLIGHT_STEP) {
    round.carry -= FLIGHT_STEP;
    flightEvents.length = 0;
    stepBall(ball, round.target, round.spot.wind, flightEvents);
    for (const what of flightEvents) {
      if (what === "goal") {
        score(round, ball, events);
        return;
      }
      if (what === "floor") {
        miss(round, ball, events);
        return;
      }
      if (what === "cat") round.catHits += 1;
      events.push({ type: "bump", what });
    }
    if (ball.time > FLIGHT_LIMIT || ball.state === "rest") {
      miss(round, ball, events);
      return;
    }
  }
}

// 골. 목표를 채우면 그 자리에서 끝난다 — 같은 걸음에 다른 일이 겹치지 않는다
function score(round: Round, ball: Ball, events: RoundEvent[]) {
  round.ball = null;
  round.made += 1;
  round.combo += 1;
  round.bestCombo = Math.max(round.bestCombo, round.combo);
  const style: GoalStyle = ball.walls > 0 ? "bank" : ball.rims > 0 ? "rim" : "clean";
  events.push({ type: "goal", ball, style, combo: round.combo });
  if (round.goal !== null && round.made >= round.goal) {
    enter(round, "done");
    events.push({ type: "clear" });
    return;
  }
  enter(round, "score");
}

function miss(round: Round, ball: Ball, events: RoundEvent[]) {
  round.ball = null;
  round.misses += 1;
  round.combo = 0;
  const { passedAt } = ball;
  const isClose = passedAt !== null && passedAt < RIM_RADIUS + NEAR_MARGIN;
  events.push({ type: "miss", ball, isNear: isClose || ball.rims > 0 });
  enter(round, "fetch");
}

// 통이 다음 자리로 간다. 보고서가 바뀌면 변주가 들어올 틈을 준다
function moveOn(round: Round, events: RoundEvent[]) {
  const after = round.at + 1,
    next = spotAt(after),
    isNewReport = next.stage !== round.spot.stage;
  round.from = { ...round.target };
  round.at += 1;
  round.spot = next;
  round.spotTime = 0;
  // 옛 자리를 보고 한 손짓은 버린다
  round.queued = null;
  placeTarget(round);
  events.push({ type: "move", isNewReport });
  const then: Phase = isNewReport ? "shift" : "fetch";
  enter(round, then);
}

function restingAt(spot: Spot): Target {
  const floor = spot.sway > 0 ? ROBOT_HEIGHT : 0;
  return { x: spot.x, z: spot.z, floor, isBlocked: false };
}

// 통의 지금 자리: 옛 자리에서 미끄러져 와서, 로봇청소기 위라면 좌우로 오간다
function placeTarget(round: Round) {
  const { spot, spotTime, from, target } = round;
  const rest = restingAt(spot);
  const slid = spotTime / SLIDE_SECONDS,
    along = Math.min(1, slid),
    left = 1 - along,
    eased = 1 - left * left * left;
  const since = spotTime - SLIDE_SECONDS,
    swayed = Math.max(0, since),
    swing = (swayed / spot.period) * Math.PI * 2,
    offset = Math.sin(swing) * spot.sway;
  target.x = from.x + (rest.x - from.x) * eased + offset;
  target.z = from.z + (rest.z - from.z) * eased;
  target.floor = from.floor + (rest.floor - from.floor) * eased;
  target.isBlocked = catAct(spot, spotTime).act === "in";
}

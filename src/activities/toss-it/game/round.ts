import type { Throw } from "./flick";
import { flightSeconds, idealThrow, launch } from "./flick";
import type { Ball, FlightEvent, Target } from "./flight";
import { FLIGHT_STEP, RIM_RADIUS, rimHeight, stepBall } from "./flight";
import type { Spot } from "./stages";
import { SPOTS, spotAt } from "./stages";

// 한 판의 판정: 종이를 구긴다(fetch) → 겨눈다(aim) → 난다(fly) → 들어가면 잠깐 기뻐하고(score) 통이 옮겨 가고,
// 두 골마다 새 보고서가 반려되어 온다(shift). 빗나가면 벌은 시간뿐 — 바로 다음 종이를 구긴다.
// 화면은 모른다. 한 판이 30초 아래로는 끝나지 않는 것은 여기 적힌 시간들이 지킨다(round.test)

/** 다음 종이를 구겨 쥐기까지(초) */
export const FETCH_SECONDS = 0.45;
/** 골이 들어간 뒤 기뻐하는 틈(초) */
export const SCORE_SECONDS = 0.5;
/** 새 보고서가 반려되어 오는 동안(초) — 선풍기·로봇청소기·고양이가 이때 들어온다 */
export const SHIFT_SECONDS = 1.2;
/** 통이 새 자리로 옮겨 가는 시간(초) */
const SLIDE_SECONDS = 0.6;
/** 로봇청소기의 높이(m) */
export const ROBOT_HEIGHT = 0.1;
/** 로봇청소기가 길의 양 끝에서 머무는 시간(초) — 종이가 나는 시간보다 길어서, 서 있는 통을 보고 던지면 대개 들어간다 */
const DWELL_SECONDS = 2;
/** 고양이의 박자(초): 통 안에 앉아 있다 → 통 옆에서 쉰다 → 엉덩이를 흔든다(예고) → 다시 뛰어든다 */
const CAT_INSIDE = 1.6,
  CAT_QUIET = 1.7;
/** 새 자리의 첫 바퀴는 더 오래 쉰다(초) — 처음 보는 판을 읽고 겨누는 보통 박자(2초 남짓)가 쉬는 틈 안에 들어오게 */
const CAT_FIRST_QUIET = 3.2;
/** 예고가 시작되고 이만큼 안에 던진 것은 못 본 것으로 친다(초) — 손이 이미 떠나고 있었다 */
const CAT_GRACE = 0.4;
/** 고양이의 예고(초) — 종이가 나는 시간(1.1~1.5초)보다 길어서, 씰룩이는 것을 못 봤다면 그 종이는 막히지 않는다 */
export const CAT_WARNING = 1.6;
/** 예고의 끝에 통으로 뛰어드는 데 걸리는 시간(초) */
export const CAT_LEAP = 0.3;
/** 같은 자리에서 이만큼 흘리면 통이 넓어지고, 더 흘리면 더 넓어진다(봐주기) */
const MERCY_AFTER = 2,
  MERCY_MORE = 4,
  MERCY_WIDE = 1.5,
  MERCY_WIDER = 1.9;
/** 첫 장: 이 각 안으로만 밀면 방향은 통에 맞춰 주고, 세기는 정답 쪽으로 이만큼만 당긴다 — 첫 손짓이 첫 골이 되되,
 *  손을 더 밀면 점선이 더 멀리 가는 것(길이 = 거리)은 보이게. 남는 차이는 넓힌 통이 받는다 */
const ASSIST_YAW = 0.26,
  ASSIST_WIDE = 1.6;
/** 첫 장에서 세기가 정답에서 벗어날 수 있는 가장 큰 폭과, 그 폭의 절반쯤에 이르는 손의 벗어남(세기 0..1) */
const ASSIST_SLACK = 0.07,
  ASSIST_SOFT = 0.3;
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
  /** 이번 판의 자리들 */
  spots: readonly Spot[];
  /** 지금 자리의 번호와 그 자리 */
  at: number;
  spot: Spot;
  /** 이 자리가 된 뒤 지난 시간(초) — 로봇청소기의 박자 */
  spotTime: number;
  /** 고양이의 박자(초). 예고를 못 본 종이가 날고 있으면 뛰어들기 직전에 멈춰 기다린다 */
  catTime: number;
  /** 이번 바퀴에 고양이가 통 밖에서 쉬는 시간(초) — 새 자리의 첫 바퀴만 길다 */
  catQuiet: number;
  /** 날고 있는 종이가 고양이의 예고 전에 던져졌나 */
  isSafeThrow: boolean;
  /** 이 자리에서 흘린 수 */
  missesHere: number;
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

/** 새 판. first: 처음 놓일 자리의 번호(계속 놀기는 목표 뒤부터), spots: 이번 판의 자리들 */
export function startRound(goal: number | null, first = 0, spots: readonly Spot[] = SPOTS): Round {
  const spot = spotAt(first, spots),
    target = restingAt(spot);
  const round: Round = {
    phase: "ready",
    phaseTime: 0,
    goal,
    made: 0,
    at: first,
    spots,
    spot,
    spotTime: SLIDE_SECONDS,
    catTime: 0,
    catQuiet: CAT_FIRST_QUIET,
    isSafeThrow: false,
    missesHere: 0,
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
  // 첫 장의 넓은 통은 손을 대기 전부터 넓다
  placeTarget(round);
  return round;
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
  stepCat(round, dt);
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

/** 고양이가 지금 무엇을 하나: 통 안 · 밖(쉰다) · 뛰어들 참(예고). t 는 그 상태로 지난 시간(초) */
export function catAct(round: Round): { act: "away" | "warn" | "in"; t: number } {
  const beat = round.catTime;
  if (!round.spot.hasCat) return { act: "away", t: beat };
  if (beat < CAT_INSIDE) return { act: "in", t: beat };
  const rested = beat - CAT_INSIDE;
  if (rested < round.catQuiet) return { act: "away", t: rested };
  return { act: "warn", t: rested - round.catQuiet };
}

/** 그 손짓으로 실제로 날아갈 던지기. 첫 장은 위쪽으로만 밀면 통에 맞춰 준다 — 점선도 이것을 그린다 */
export function aimed(round: Round, input: Throw): Throw {
  if (!isFirstSheet(round)) return input;
  const ideal = idealThrow(round.target, round.spot.wind),
    gap = input.yaw - ideal.yaw,
    off = Math.abs(gap);
  if (off >= ASSIST_YAW) return input;
  // 정답 가까이에서는 손을 따라 움직이고, 멀어질수록 덜 따라간다(넓힌 통 밖으로는 나가지 않는다)
  const over = (input.power - ideal.power) / ASSIST_SOFT,
    slack = Math.tanh(over) * ASSIST_SLACK;
  return { yaw: ideal.yaw, power: ideal.power + slack };
}

/** 움직이는 통을 앞서 겨눈 던지기: 종이가 닿을 때 통이 있을 자리로 — 시연이 보여 준다 */
export function leadThrow(round: Round): Throw {
  const { target, spot } = round;
  const ahead = { ...target },
    top = rimHeight(target);
  let seconds = 1.3,
    lead = idealThrow(target, spot.wind);
  for (let i = 0; i < 3; i += 1) {
    ahead.x = binAhead(round, seconds);
    lead = idealThrow(ahead, spot.wind);
    seconds = flightSeconds(lead, spot.wind, top);
  }
  return lead;
}

/** 지금부터 seconds 뒤에 통이 있을 옆자리(m) — 움직이는 통을 앞서 겨눌 단서 */
export function binAhead(round: Round, seconds: number): number {
  const { spot, spotTime } = round;
  const then = spotTime - SLIDE_SECONDS + seconds;
  return spot.x + swayAt(spot, then);
}

/* ─── 내부 ─────────────────────────── */

function isFirstSheet(round: Round) {
  return round.goal !== null && round.at === 0 && round.made === 0;
}

function enter(round: Round, phase: Phase) {
  round.phase = phase;
  round.phaseTime = 0;
}

function toss(round: Round, input: Throw, events: RoundEvent[]) {
  round.queued = null;
  const flown = aimed(round, input);
  round.ball = launch(flown);
  const cat = catAct(round);
  round.isSafeThrow = cat.act === "away" || (cat.act === "warn" && cat.t < CAT_GRACE);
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
  round.missesHere += 1;
  round.combo = 0;
  const { passedAt } = ball;
  const isClose = passedAt !== null && passedAt < RIM_RADIUS + NEAR_MARGIN;
  events.push({ type: "miss", ball, isNear: isClose || ball.rims > 0 });
  enter(round, "fetch");
}

// 통이 다음 자리로 간다. 보고서가 바뀌면 변주가 들어올 틈을 준다
function moveOn(round: Round, events: RoundEvent[]) {
  const after = round.at + 1,
    next = spotAt(after, round.spots),
    isNewReport = next.stage !== round.spot.stage;
  round.from = { ...round.target };
  round.at += 1;
  round.spot = next;
  round.spotTime = 0;
  // 새 자리의 고양이는 통 안에서 시작한다 — 겨눌 수 있게 될 즈음 나오므로 첫 틈이 반드시 있다
  round.catTime = 0;
  round.catQuiet = CAT_FIRST_QUIET;
  round.missesHere = 0;
  // 옛 자리를 보고 한 손짓은 버린다
  round.queued = null;
  placeTarget(round);
  events.push({ type: "move", isNewReport });
  const then: Phase = isNewReport ? "shift" : "fetch";
  enter(round, then);
}

function restingAt(spot: Spot): Target {
  const floor = spot.sway > 0 ? ROBOT_HEIGHT : 0;
  return { x: spot.x, z: spot.z, floor, isBlocked: false, wide: 1 };
}

// 통의 지금 자리: 옛 자리에서 미끄러져 와서, 로봇청소기 위라면 좌우로 오간다
function placeTarget(round: Round) {
  const { spot, spotTime, from, target, missesHere } = round;
  const rest = restingAt(spot);
  const slid = spotTime / SLIDE_SECONDS,
    along = Math.min(1, slid),
    left = 1 - along,
    eased = 1 - left * left * left;
  const since = spotTime - SLIDE_SECONDS,
    swayed = Math.max(0, since),
    offset = swayAt(spot, swayed);
  target.x = from.x + (rest.x - from.x) * eased + offset;
  target.z = from.z + (rest.z - from.z) * eased;
  target.floor = from.floor + (rest.floor - from.floor) * eased;
  target.isBlocked = catAct(round).act === "in";
  const mercy = missesHere >= MERCY_MORE ? MERCY_WIDER : MERCY_WIDE,
    plain = isFirstSheet(round) ? ASSIST_WIDE : 1;
  target.wide = missesHere >= MERCY_AFTER ? mercy : plain;
}

// 로봇청소기가 가운데에서 벗어난 만큼(m): 가운데서 떠나 한쪽 끝으로 가서 머물고, 반대쪽 끝으로 가서 머문다
function swayAt(spot: Spot, time: number): number {
  if (spot.sway <= 0 || time <= 0) return 0;
  const travel = spot.period / 2 - DWELL_SECONDS,
    start = travel / 2,
    beat = (time + start) % spot.period;
  const half = travel + DWELL_SECONDS,
    isReturning = beat >= half,
    within = isReturning ? beat - half : beat,
    gone = within / travel,
    ratio = Math.min(1, gone),
    smooth = ratio * ratio * (3 - 2 * ratio),
    side = smooth * 2 - 1;
  return (isReturning ? -side : side) * spot.sway;
}

// 고양이의 박자. 예고 전에 던진 종이가 날고 있으면 뛰어들기 직전에서 기다린다 — 못 본 예고에 막히는 일이 없다
function stepCat(round: Round, dt: number) {
  if (!round.spot.hasCat) return;
  const cycle = CAT_INSIDE + round.catQuiet + CAT_WARNING,
    brink = cycle - CAT_LEAP,
    next = round.catTime + dt;
  const isWaiting = round.ball !== null && round.isSafeThrow && round.catTime <= brink;
  if (isWaiting) {
    round.catTime = Math.min(next, brink);
    return;
  }
  round.catTime = next;
  if (next < cycle) return;
  // 한 바퀴 돌았다: 다음 바퀴부터는 제 박자
  round.catTime = next - cycle;
  round.catQuiet = CAT_QUIET;
}

import type { Dice } from "./course";
import { makeLog, rollDice } from "./course";
import type { Kind, Log, Side } from "./rules";
import {
  CRACK_LOCK,
  EARLY_TAP,
  GOAL,
  GOLD_EVERY,
  MERCY_RUN,
  MERCY_STUCKS,
  PERCH_GRACE,
  PERCH_SECONDS,
  SCARED_SECONDS,
  SLIP_SECONDS,
  STUCK_SECONDS,
  WIGGLE_COST,
  WIGGLE_MOST,
  arriveSeconds,
  hitsOf,
  worthOf,
} from "./rules";

// 한 판의 판정: 그루터기에 통나무가 오르고, 누른 쪽에서 도끼가 내려온다. 옹이 쪽을 치면 박히고, 다람쥐가 앉아 있을 때 치면
// 장작을 하나 뺏긴다. 이어 쪼갤수록 다음 통나무가 빨리 온다. 보이기(그리기·소리)는 모른다 — 일어난 일을 RoundEvent 로 돌려준다

/**
 * 지금 무엇을 하는 중:
 * 통나무가 오는 중 · 젖은 것이 미끄러져 도는 중 · 다람쥐가 앉아 있음 · 칠 수 있음 · 굵은 것에 금이 감 · 도끼가 박힘 · 다람쥐에 놀람 · 다 모음
 */
export type Phase = "arrive" | "slip" | "perch" | "ready" | "crack" | "stuck" | "scared" | "done";

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "arrive"; log: Log; seconds: number }
  | { type: "land" | "slip" | "leave" | "wiggle" | "flail" | "ease" | "clear" }
  | { type: "hold"; side: Side }
  | { type: "crack"; side: Side }
  | { type: "split"; side: Side; kind: Kind; worth: number; combo: number; isLast: boolean }
  | { type: "stuck"; side: Side }
  | { type: "free"; isKnotGone: boolean }
  | { type: "scare"; isStolen: boolean }
  | { type: "gold"; at: number };

/** 한 판의 지금 */
export interface Round {
  /** 모을 장작. null 이면 끝없이(계속 놀기) */
  goal: number | null;
  dice: Dice;
  /** 지금까지 만든 통나무의 수 */
  made: number;
  /** 그루터기의 통나무(오는 중일 수도 있다)와 몇 번째인가(0부터) */
  log: Log;
  logNo: number;
  /** 그 통나무가 올 때의 종류(다람쥐가 떠나면 log 는 옹이 통나무가 된다) */
  born: Kind;
  hitsLeft: number;
  /** 다음에 올 둘 */
  queue: Log[];
  phase: Phase;
  /** 이 상태의 남은 시간과 처음 길이(초). 칠 수 있을 때(ready)는 쓰지 않는다 */
  phaseLeft: number;
  phaseSpan: number;
  /** 미리 눌러 둔 쪽 — 칠 수 있게 되는 순간 친다 */
  held: Side | 0;
  wood: number;
  /** 이어 쪼갠 수(박자)와 이 판의 최고 */
  combo: number;
  bestCombo: number;
  /** 도끼가 박힌 수·다람쥐에게 뺏긴 수·쪼갠 통나무의 수 */
  stucks: number;
  stolen: number;
  splits: number;
  /** 이 통나무에 박힌 수·이 통나무를 그르쳤나·연달아 그르친 통나무의 수 */
  stuckHere: number;
  hasFailedHere: boolean;
  missRun: number;
  /** 줄 금빛 장작이 남았다(다음 통나무가 정해지면 준다) */
  isGoldDue: boolean;
  /** 종류마다 지금까지 그루터기에 오른 수(처음 몇 번은 손 그림이 가르친다) */
  seen: Record<Kind, number>;
}

/** 판의 처음: 첫 통나무는 이미 그루터기에 있다(첫 손길이 곧 첫 장작) */
export function startRound(seed: number, goal: number | null = GOAL): Round {
  const dice = rollDice(seed);
  const log = makeLog(0, dice),
    queue = [makeLog(1, dice), makeLog(2, dice)];
  const seen = { plain: 0, knot: 0, thick: 0, wet: 0, squirrel: 0, gold: 0 };
  seen[log.kind] = 1;
  return {
    goal,
    dice,
    made: 3,
    log,
    logNo: 0,
    born: log.kind,
    hitsLeft: hitsOf(log.kind),
    queue,
    phase: "ready",
    phaseLeft: 0,
    phaseSpan: 0,
    held: 0,
    wood: 0,
    combo: 0,
    bestCombo: 0,
    stucks: 0,
    stolen: 0,
    splits: 0,
    stuckHere: 0,
    hasFailedHere: false,
    missRun: 0,
    isGoldDue: false,
    seen,
  };
}

/** 깬 판을 끝없이 잇는다(계속 놀기): 모은 것은 그대로, 다음 통나무부터 */
export function freeRound(round: Round): RoundEvent[] {
  round.goal = null;
  if (round.phase !== "done") return [];
  const events: RoundEvent[] = [];
  bringNext(round, events);
  return events;
}

/** 한쪽을 눌렀다 */
export function tapRound(round: Round, side: Side): RoundEvent[] {
  const events: RoundEvent[] = [];
  const { phase } = round;
  if (phase === "done") return events;
  if (phase === "ready") {
    strike(round, side, events);
    return events;
  }
  const isPerched = phase === "perch" && round.phaseLeft > PERCH_GRACE;
  if (isPerched) {
    scare(round, events);
    return events;
  }
  const isBlocked = phase === "stuck" || phase === "scared";
  if (isBlocked && round.phaseLeft > EARLY_TAP) {
    if (phase === "stuck") wiggle(round);
    const type = phase === "stuck" ? "wiggle" : "flail";
    events.push({ type });
    return events;
  }
  round.held = side;
  events.push({ type: "hold", side });
  return events;
}

/** 한 걸음(dt 초) */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.phase === "ready" || round.phase === "done") return events;
  round.phaseLeft -= dt;
  // 넘친 시간은 다음 상태가 이어 쓴다 — 프레임 길이에 따라 판이 느려지지 않게
  for (let guard = 0; guard < 4 && round.phaseLeft <= 0; guard += 1) {
    const over = -round.phaseLeft;
    finishPhase(round, events);
    if (isWaiting(round.phase)) round.phaseLeft -= over;
    else break;
  }
  return events;
}

/* ─── 내부 ─────────────────────────── */

function isWaiting(phase: Phase): boolean {
  return phase !== "ready" && phase !== "done";
}

function wait(round: Round, phase: Phase, seconds: number) {
  round.phase = phase;
  round.phaseLeft = seconds;
  round.phaseSpan = seconds;
}

// 기다림이 끝났다: 다음 기다림으로 가거나, 칠 수 있게 된다(미리 눌러 둔 것이 있으면 바로 친다)
function finishPhase(round: Round, events: RoundEvent[]) {
  const { phase, log } = round;
  if (phase === "arrive") {
    events.push({ type: "land" });
    if (log.kind === "wet") {
      events.push({ type: "slip" });
      wait(round, "slip", SLIP_SECONDS);
      return;
    }
    if (log.kind === "squirrel") {
      wait(round, "perch", PERCH_SECONDS);
      // 다람쥐가 탄 것을 보고도 미리 눌러 뒀다면 그대로 친 것이다
      if (round.held !== 0) scare(round, events);
      return;
    }
  }
  if (phase === "perch") {
    round.log = { kind: "knot", knot: log.knot };
    events.push({ type: "leave" });
  }
  if (phase === "stuck") {
    const isKnotGone = round.stuckHere >= MERCY_STUCKS;
    if (isKnotGone) round.log = { kind: log.kind, knot: 0 };
    events.push({ type: "free", isKnotGone });
  }
  round.phase = "ready";
  const side = round.held;
  if (side !== 0) strike(round, side, events);
}

function strike(round: Round, side: Side, events: RoundEvent[]) {
  round.held = 0;
  if (round.log.knot === side) {
    round.stuckHere += 1;
    round.stucks += 1;
    fail(round, events);
    events.push({ type: "stuck", side });
    wait(round, "stuck", STUCK_SECONDS);
    return;
  }
  round.hitsLeft -= 1;
  if (round.hitsLeft > 0) {
    events.push({ type: "crack", side });
    wait(round, "crack", CRACK_LOCK);
    return;
  }
  split(round, side, events);
}

function split(round: Round, side: Side, events: RoundEvent[]) {
  const { kind } = round.log,
    worth = worthOf(kind);
  round.wood += worth;
  round.splits += 1;
  round.combo += 1;
  round.bestCombo = Math.max(round.bestCombo, round.combo);
  if (!round.hasFailedHere) round.missRun = 0;
  if (round.combo % GOLD_EVERY === 0) round.isGoldDue = true;
  const isLast = round.goal !== null && round.wood >= round.goal;
  events.push({ type: "split", side, kind, worth, combo: round.combo, isLast });
  if (isLast) {
    // 깬 순간에는 여기서 멈춘다 — 같은 걸음에 다음 통나무나 벌이 끼어들지 않게
    round.phase = "done";
    round.held = 0;
    events.push({ type: "clear" });
    return;
  }
  bringNext(round, events);
}

function bringNext(round: Round, events: RoundEvent[]) {
  const next = round.queue.shift() ?? makeLog(round.made, round.dice);
  const coming = makeLog(round.made, round.dice);
  round.queue.push(coming);
  round.made += 1;
  round.log = next;
  round.logNo += 1;
  round.born = next.kind;
  round.hitsLeft = hitsOf(next.kind);
  round.stuckHere = 0;
  round.hasFailedHere = false;
  round.seen[next.kind] += 1;
  const seconds = arriveSeconds(round.combo);
  events.push({ type: "arrive", log: next, seconds });
  wait(round, "arrive", seconds);
  giveGold(round, events);
}

// 금빛 장작은 기다리는 줄에서 바뀐다(미리 보인다). 굵은 것·젖은 것·다람쥐가 앉은 것은 그대로 두고 그다음 것을 바꾼다
function giveGold(round: Round, events: RoundEvent[]) {
  if (!round.isGoldDue) return;
  const at = round.queue.findIndex((log) => log.kind === "plain" || log.kind === "knot");
  if (at < 0) return;
  round.queue[at] = { kind: "gold", knot: round.queue[at].knot };
  round.isGoldDue = false;
  events.push({ type: "gold", at });
}

function scare(round: Round, events: RoundEvent[]) {
  round.held = 0;
  const isStolen = round.wood > 0;
  if (isStolen) {
    round.wood -= 1;
    round.stolen += 1;
  }
  round.log = { kind: "knot", knot: round.log.knot };
  fail(round, events);
  events.push({ type: "scare", isStolen });
  wait(round, "scared", SCARED_SECONDS);
}

// 그르쳤다: 박자가 반으로 줄고, 연달아 그르치면 다음 통나무를 쉬운 것으로 바꿔 준다
function fail(round: Round, events: RoundEvent[]) {
  // 박자는 반만 잃는다 — 한 번의 실수가 그 뒤 여러 통나무까지 느리게 하지 않게
  round.combo = (round.combo - (round.combo % 2)) / 2;
  if (round.hasFailedHere) return;
  round.hasFailedHere = true;
  round.missRun += 1;
  if (round.missRun < MERCY_RUN) return;
  const [next] = round.queue;
  if (next.kind !== "knot" && next.kind !== "wet") return;
  round.queue[0] = { kind: "plain", knot: 0 };
  events.push({ type: "ease" });
}

// 박힌 도끼를 마구 흔들면 더 박힌다(상한까지)
function wiggle(round: Round) {
  const most = STUCK_SECONDS + WIGGLE_MOST,
    room = most - round.phaseSpan,
    cost = Math.min(WIGGLE_COST, room);
  if (cost <= 0) return;
  round.phaseLeft += cost;
  round.phaseSpan += cost;
}

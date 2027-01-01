import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import type { Dir, Kind } from "./items";
import { DIRS, HOME, TENDED } from "./items";
import type { Slot } from "./queue";
import { GOAL, anyKind, binsAt, buildQueue } from "./queue";

// 한 판의 판정(그리지 않는다): 손앞의 물건 하나, 밀기와 톡 누르기, 맞으면 다음 것이 오고 틀리면 통이 뱉어 다시 온다.
// 이어서 맞힐수록 다음 것이 빨리 온다 — 기록을 줄이는 길은 그것뿐이다

/** 다음 물건이 손에 오기까지(초): 처음과, 한창 이어 맞힐 때. 틀리면 처음 빠르기로 돌아간다 */
export const GAP_SLOW = 0.84,
  GAP_FAST = 0.585;
/** 이만큼 이어 맞히면 가장 빨리 온다 — 판의 뒤쪽에서야 닿는다 */
export const COMBO_FULL = 20;
/** 라벨을 떼는 데 걸리는 시간(초) */
export const PEEL_SECONDS = 0.3;
/** 고양이는 이만큼 쓰다듬어야 일어난다 */
export const PET_STROKES = 3;
/** 한 번 쓰다듬는 시간과, 다 쓰다듬은 고양이가 나가는 시간(초) */
export const STROKE_SECONDS = 0.28,
  PET_SECONDS = 0.6;
/** 통이 뱉은 것이 손에 돌아오기까지·놀란 고양이가 내려가기까지(초) */
export const SPIT_SECONDS = 1.1,
  SCARE_SECONDS = 2;
/** 새 통이 내려앉는 데 걸리는 시간(초). 그동안 물건은 손에 와 있지만 밀 수는 없다 — 통과 손 그림을 볼 틈 */
export const OPEN_SECONDS = 1.4;
/** 마지막 큰 상자는 무거워서 늦게 온다(초) */
export const HEAVY_SECONDS = 1;
/** 손앞에 두고 이만큼 망설이면 손 그림이 알려 준다(초) */
const STUCK_SECONDS = 1;
/** 봐줘서 넣을 때 허둥대는 시간(초) */
const FUMBLE_SECONDS = 0.2;
/** 고양이가 고개를 젓는 시간(초) */
const REFUSE_SECONDS = 0.3;
/** 물건이 오기 전에 미리 한 손짓은 이만큼만 기억한다(초) — 가장 느린 간격보다 길어, 던지자마자 민 것도 먹힌다 */
export const BUFFER_SECONDS = 0.95;
/** 던진 뒤 이 안에 같은 쪽으로 또 민 것은 손이 두 번 튕긴 것이다(초) */
const BOUNCE_SECONDS = 0.2;
/** 같은 물건을 한 번 틀리면 손 그림이 알려 주고, 이만큼 틀리면 어디로 밀어도 넣어 준다(라벨은 저절로 떨어진다) */
const HINT_AFTER = 1,
  HELP_AFTER = 4;

/** 손이 한 것 */
export type Input = { type: "swipe"; dir: Dir } | { type: "tap" };

/** 판에서 일어난 일 — 그리는 쪽이 받아 보여 준다 */
export type RoundEvent =
  /** 통에 들어갔다(isHelped: 틀렸지만 봐줬다). sorted 는 넣은 수 */
  | { type: "toss"; kind: Kind; dir: Dir; combo: number; sorted: number; isHelped: boolean }
  /** 틀렸다: 그 통이 뱉어 손으로 돌아온다. isKnocked 면 그 바람에 라벨이 떨어졌다 */
  | { type: "spit"; kind: Kind; dir: Dir; isKnocked: boolean }
  /** 다음 물건이 gap 초에 걸쳐 손으로 온다 */
  | { type: "serve"; kind: Kind; gap: number }
  /** 새 통이 열렸다 */
  | { type: "open"; dir: Dir }
  | { type: "peel" }
  /** 고양이를 한 번 쓰다듬었다. left 는 더 쓰다듬을 수 — 0 이면 고양이가 나간다 */
  | { type: "pet"; left: number }
  /** 고양이째 버리려 했다 */
  | { type: "scare"; dir: Dir }
  /** 처음 보는 고양이를 밀었다 — 벌 없이 고개만 젓는다 */
  | { type: "refuse" }
  /** 통 없는 쪽으로 밀었거나 누를 것 없는 물건을 눌렀다 — 벌 없이 들썩인다 */
  | { type: "nudge"; dir: Dir | null }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  readonly rand: Rng;
  /** 끝없이 노는 판이면 빈 목록(물건을 그때그때 뽑는다) */
  readonly slots: readonly Slot[];
  /** 지금 손앞의 차례 */
  at: number;
  /** 지금 물건(손보면 바뀐다)과 그 다음 물건 */
  kind: Kind;
  next: Kind;
  isGuided: boolean;
  /** 이 물건을 틀린 수·쓰다듬은 수·손앞에 둔 채 흐른 시간(초) */
  fails: number;
  strokes: number;
  idle: number;
  /** 물건을 다룰 수 있기까지 남은 시간(초). 0 이면 손앞에 있다 */
  lock: number;
  /** 새 통이 내려앉기까지 남은 시간(초). 그동안 민 것은 통이 앉으면 나간다 */
  binLock: number;
  /** 미리 한 손짓. isSeen: 물건이 손에 온 뒤에 했다(오래돼도 버리지 않는다) */
  buffer: { input: Input; at: number; isSeen: boolean } | null;
  /** 마지막으로 물건을 던진 손짓 */
  flick: { dir: Dir; at: number } | null;
  time: number;
  sorted: number;
  combo: number;
  bestCombo: number;
  mistakes: number;
  scares: number;
  isDone: boolean;
}

/** 새 판. isEndless 면 통 넷으로 끝없이 */
export function startRound(seed: number, isEndless = false): Round {
  const rand = seeded(seed);
  const slots = isEndless ? [] : buildQueue(rand);
  const round: Round = {
    rand,
    slots,
    at: 0,
    kind: "pet",
    next: "pet",
    isGuided: false,
    fails: 0,
    strokes: 0,
    idle: 0,
    lock: 0,
    binLock: 0,
    buffer: null,
    flick: null,
    time: 0,
    sorted: 0,
    combo: 0,
    bestCombo: 0,
    mistakes: 0,
    scares: 0,
    isDone: false,
  };
  const first = slotAfter(round, 0);
  round.kind = first.kind;
  round.isGuided = first.isGuided;
  round.next = slotAfter(round, 1).kind;
  return round;
}

/** 지금 열려 있는 통들 */
export function openDirs(round: Round): readonly Dir[] {
  const count = round.slots.length === 0 ? DIRS.length : binsAt(round.at);
  return DIRS.slice(0, count);
}

/** 이어 맞힌 수 → 다음 물건이 오는 데 걸리는 시간(초) */
export function gapOf(combo: number): number {
  const ratio = combo / COMBO_FULL,
    warmth = Math.min(1, ratio);
  return GAP_SLOW + (GAP_FAST - GAP_SLOW) * warmth;
}

/** 지금 물건에 할 일: 톡 누르기("tap") 또는 밀 쪽 */
export function answerOf(round: Round): Dir | "tap" {
  return TENDED[round.kind] ? "tap" : HOME[round.kind];
}

/** 손 그림으로 알려 줄 때인가(처음 보는 것이거나 거듭 틀렸다) */
export function needsHint(round: Round): boolean {
  if (round.isDone) return false;
  return round.isGuided || round.fails >= HINT_AFTER || round.idle >= STUCK_SECONDS;
}

/** 손이 무언가를 했다 */
export function act(round: Round, input: Input): RoundEvent[] {
  if (round.isDone) return [];
  const isWaitingForBin = round.binLock > 0 && input.type === "swipe";
  if (round.lock > 0 || isWaitingForBin) {
    if (isBounce(round, input)) return [];
    round.buffer = { input, at: round.time, isSeen: round.lock === 0 };
    return [];
  }
  if (input.type === "tap") return tap(round);
  const { sorted } = round;
  const events = swipe(round, input.dir);
  if (round.sorted > sorted) round.flick = { dir: input.dir, at: round.time };
  return events;
}

/** dt 초가 흘렀다 */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  round.time += dt;
  if (round.isDone) return [];
  const wasBusy = round.lock > 0 || round.binLock > 0;
  if (round.lock <= 0) round.idle += dt;
  const lock = round.lock - dt,
    binLock = round.binLock - dt;
  round.lock = Math.max(0, lock);
  round.binLock = Math.max(0, binLock);
  const { buffer } = round;
  if (!wasBusy || !buffer || round.lock > 0) return [];
  // 물건이 손에 온 순간: 오기 직전의 손짓은 본 것으로 치고, 오래된 손짓은 버린다
  if (!buffer.isSeen) {
    const isFresh = round.time - buffer.at <= BUFFER_SECONDS;
    if (!isFresh) round.buffer = null;
    buffer.isSeen = isFresh;
  }
  if (!buffer.isSeen) return [];
  // 미는 손짓은 새 통이 앉을 때까지 더 기다린다
  if (round.binLock > 0 && buffer.input.type === "swipe") return [];
  round.buffer = null;
  return act(round, buffer.input);
}

/* ─── 내부 ─────────────────────────── */

// 두 번 튕긴 손짓인가: 방금 던진 쪽으로 곧바로 또 밀었는데 다음 물건의 답은 아니다 — 읽고 민 것이 아니니 벌하지 않는다
function isBounce(round: Round, input: Input): boolean {
  const { flick } = round;
  if (!flick || input.type !== "swipe" || input.dir !== flick.dir) return false;
  return round.time - flick.at <= BOUNCE_SECONDS && answerOf(round) !== input.dir;
}

// 그 차례의 물건. 끝없는 판은 차례가 없어 그때그때 뽑는다(부를 때마다 새로 뽑으니 한 차례에 한 번만 부른다)
function slotAfter(round: Round, index: number): Slot {
  const known = round.slots[index];
  if (known) return known;
  const kind = round.slots.length === 0 ? anyKind(round.rand) : "bigBox";
  return { kind, isGuided: false };
}

function tap(round: Round): RoundEvent[] {
  const tended = TENDED[round.kind];
  if (!tended) return [{ type: "nudge", dir: null }];
  round.idle = 0;
  if (round.kind !== "catBox") {
    round.kind = tended;
    round.lock = PEEL_SECONDS;
    return [{ type: "peel" }];
  }
  round.strokes += 1;
  const left = PET_STROKES - round.strokes;
  if (left === 0) round.kind = tended;
  round.lock = left === 0 ? PET_SECONDS : STROKE_SECONDS;
  return [{ type: "pet", left }];
}

function swipe(round: Round, dir: Dir): RoundEvent[] {
  const { kind } = round;
  const isForgiven = round.isGuided || round.fails >= HELP_AFTER;
  round.idle = 0;
  if (kind === "catBox") return shoo(round, dir);
  if (!openDirs(round).includes(dir)) return [{ type: "nudge", dir }];
  const home = HOME[kind];
  const isRight = dir === home && kind !== "petLabel";
  if (isRight) return toss(round, home, false);
  if (isForgiven) {
    // 라벨도 던지는 김에 떼어 준다
    round.kind = TENDED[kind] ?? kind;
    return toss(round, home, true);
  }
  return miss(round, dir);
}

// 고양이째 밀었다: 처음 보는 고양이면 고개만 젓고, 아니면 놀란 고양이가 뛰쳐나간다(상자는 남는다)
function shoo(round: Round, dir: Dir): RoundEvent[] {
  if (round.isGuided) {
    round.lock = REFUSE_SECONDS;
    return [{ type: "refuse" }];
  }
  round.kind = "box";
  round.lock = SCARE_SECONDS;
  round.combo = 0;
  round.mistakes += 1;
  round.scares += 1;
  return [{ type: "scare", dir }];
}

function miss(round: Round, dir: Dir): RoundEvent[] {
  const { kind } = round;
  round.fails += 1;
  round.mistakes += 1;
  round.combo = 0;
  round.lock = SPIT_SECONDS;
  // 거듭 뱉기면 그 바람에 라벨이 떨어진다 — 같은 데서 계속 막히지 않게
  const isKnocked = kind === "petLabel" && round.fails >= HELP_AFTER;
  if (isKnocked) round.kind = "pet";
  return [{ type: "spit", kind, dir, isKnocked }];
}

function toss(round: Round, dir: Dir, isHelped: boolean): RoundEvent[] {
  const { kind } = round;
  round.sorted += 1;
  round.combo += 1;
  round.bestCombo = Math.max(round.bestCombo, round.combo);
  const { combo, sorted } = round;
  const events: RoundEvent[] = [{ type: "toss", kind, dir, combo, sorted, isHelped }];
  const isEndless = round.slots.length === 0;
  if (!isEndless && sorted >= GOAL) {
    round.isDone = true;
    events.push({ type: "clear" });
    return events;
  }
  const before = openDirs(round).length;
  round.at += 1;
  const slot: Slot = isEndless ? { kind: round.next, isGuided: false } : slotAfter(round, round.at);
  round.kind = slot.kind;
  round.isGuided = slot.isGuided;
  const after = round.at + 1;
  round.next = slotAfter(round, after).kind;
  round.fails = 0;
  round.strokes = 0;
  round.idle = 0;
  const opened = openDirs(round);
  const isOpening = opened.length > before;
  const newest = opened[opened.length - 1];
  if (isOpening) events.push({ type: "open", dir: newest });
  const fumble = isHelped ? FUMBLE_SECONDS : 0,
    heft = slot.kind === "bigBox" ? HEAVY_SECONDS : 0,
    gap = gapOf(combo) + fumble + heft;
  round.lock = gap;
  round.binLock = isOpening ? gap + OPEN_SECONDS : 0;
  events.push({ type: "serve", kind: slot.kind, gap });
  return events;
}

import type { Stride } from "./gentle";
import { GENTLE_SPEED, speedOf, stride } from "./gentle";
import type { Point } from "./path";
import { nearest, pointAt } from "./path";
import type { Span, Tape } from "./tapes";
import { GOAL, LAND, layTape, reversed } from "./tapes";

// 한 판의 판정. 손가락이 움직인 만큼 칼이 움직이고(누른 자리는 상관없다), 칼이 테이프를 따라간 데까지 뜯긴다.
// 칼이 테이프 밖으로 나가면 삐끗 — 테이프가 마지막으로 제대로 돈 모서리까지 다시 붙는다(모서리가 없으면 처음까지).
// 파손주의 스티커 위는 긋지 못한다(삐끗) — 바로 앞에서 손을 떼면 스티커 너머로 건너뛰고, 다시 누르면 거기서 긋는다.
// "살살" 구간(깨지는 것)에서는 칼이 빠르면 삐끗 — 손길이 온 때(at, 벽시계의 초)를 받아 빠르기를 잰다.
// 배우는 상자는 어느 끝에서 그어도 된다 — 손이 반대쪽 끝에 닿거나 거꾸로 그으면 테이프를 뒤집어 거기서부터 긋는다.
// 그 뒤의 상자에서 깃발 쪽을 누르고 거꾸로 그은 손은 삐끗으로 세지 않는다 — 처음 자리만 알려 준다.
// 고양이가 앉은 자리에서는 칼이 멈춘다(삐끗은 아니다) — 콕 건드리면 잠깐 뒤에 비킨다.
// 한 판의 시간은 모른다 — 시계는 Game 이 벽시계로 잰다

/** 손가락이 한 번에 멀리 움직여도 이만큼씩 끊어서 본다(상자 칸) — 빨리 그어도 판정이 같고, 꺾인 데를 건너뛰지 못한다 */
const STEP = 3;
/** 뜯긴 데에서 이만큼 앞까지만 칼이 닿은 것으로 친다 — 꺾인 테이프를 가로질러 다음 줄로 넘어가지 못한다 */
const AHEAD = 12;
/** 긋다가 손을 떼면 테이프가 이만큼 다시 붙는다 — 톡톡 끊어 누르며 조금씩 밀어 가는 손이 이득을 못 본다 */
const STICK_BACK = 20;
/** 모서리를 돌고 이만큼 더 그어야 그 모서리가 잡힌다 — 모서리를 지나쳐 삐끗한 손은 그 앞 모서리로 돌아간다 */
export const HOLD = 22;
/** 끝에서 이만큼 안으로 들어오면 다 그은 것이다 — 끝 고리에 칼이 닿으면 뜯긴다(끝점을 정확히 찍지 않아도 된다) */
const END_SLACK = 6;
/** 테이프 굵기의 이만큼(비율)을 넘게 벗어나면 아슬아슬 · "살살" 구간에서 한계 빠르기의 이만큼(비율)을 넘으면 아슬아슬 */
const CLOSE = 0.72,
  HASTY = 0.8;
/** 누르고 이만큼(상자 칸)도 안 움직이고 뗀 손은 톡 건드린 것이다 — 테이프가 다시 붙지 않는다(얻는 것도 없다) */
const TAP = 3;
/** 같은 데로 이만큼 연달아 돌아갈 때마다 그 상자의 테이프가 RELIEF(상자 칸)만큼 굵어진다(RELIEF_MOST 까지) — 한 모서리에 갇히지 않는다 */
const STUCK = 2,
  RELIEF = 3,
  RELIEF_MOST = 6;
/** 건너뛰는 자리에 이만큼(상자 칸) 못 미친 데까지는 "고리에 거의 다 와서 뗐다"로 본다 */
const NEARLY = 70;
/** 배우는 상자에서 누른 뒤 이만큼(상자 칸) 가기 전에 거꾸로 그으면 테이프를 뒤집는다 */
const FLIP_WITHIN = 40;
/** 고양이를 콕 건드리고 이만큼(초) 뒤에 비킨다 · 앉은 자리에 이만큼(상자 칸) 다가가면 건드린 것이다 */
export const PAW_SECONDS = 0.9;
const PAW_NEAR = 2;
/** 상자를 뜯고 다음 상자가 놓여 그을 수 있기까지(초) — 꺼낸 물건을 볼 틈이다. 화면(Game)과 기록을 재는 손이 같이 쓴다 */
export const NEXT_BOX_SECONDS = 0.7;

/** 손가락이 움직인 결과: 아무 일 없음 · 뜯는 중 · 아슬아슬하게 뜯는 중 · 삐끗(잡은 모서리로) · 상자 하나 뜯음 · 열 개 다 뜯음 ·
 * 엉뚱한 데서 그었다(뜯은 것 없이 테이프 밖으로 — 삐끗으로 세지 않고 칼만 놓친다) · 고양이에 막혔다 */
export type Outcome = "none" | "cut" | "close" | "slip" | "open" | "clear" | "astray" | "bump";

/** 삐끗한 까닭: 테이프 밖으로 나갔다 · 파손주의 스티커를 그었다 · "살살" 구간을 빨리 그었다 */
export type SlipCause = "edge" | "sticker" | "rush";

/** 한 판 */
export interface Round {
  seed: number;
  /** 다 뜯은 상자의 수(= 지금 뜯는 상자의 차례, 0부터) */
  opened: number;
  tape: Tape;
  /** 이 상자의 테이프를 처음부터 여기까지 뜯었다(길이) */
  cut: number;
  /** 칼의 자리. 손을 대고 있는 동안만 있다 */
  knife: Point | null;
  /** 누르고 있는 손가락(pointerId). 삐끗한 뒤에도 뗄 때까지 남는다 — 뗐다가 다시 눌러야 칼을 잡는다 */
  finger: number | null;
  /** 삐끗한 수(이 판 모두) */
  slips: number;
  /** 마지막으로 삐끗한 자리 */
  slipAt: Point | null;
  /** 마지막으로 삐끗한 까닭 */
  slipCause: SlipCause | null;
  /** 상자마다 삐끗한 수(상자의 차례로 찾는다) — 끝 화면이 어디서 삐끗했는지 말한다 */
  slipsBy: number[];
  /** 상자마다 마지막으로 삐끗한 까닭 */
  causesBy: SlipCause[];
  /** 고양이를 처음 건드린 때(초, 아직이면 null) · 고양이가 비켰나 */
  pawAt: number | null;
  isPawGone: boolean;
  /** 이 상자에서 마지막으로 돌아간 데(길이)와 거기로 연달아 돌아간 수 */
  backAt: number | null;
  backs: number;
  /** 이 상자의 테이프가 굵어진 만큼(같은 데서 거듭 삐끗한 손에게) */
  ease: number;
  /** 누른 뒤 손가락이 움직인 길이 · 누를 때 뜯겨 있던 데 · 처음보다 끝(깃발)에 가까운 데를 눌렀나 */
  stroke: number;
  pressedCut: number;
  isFromFlag: boolean;
  /** 마지막 손길이 온 때(초) · "살살" 구간에서 칼이 지나간 자리들 · 그 빠르기(한계의 몇 배인가, 구간 밖은 0) */
  movedAt: number | null;
  strides: Stride[];
  haste: number;
}

/** 새 판. opened 를 주면 그만큼 뜯은 데서 시작한다(깬 뒤 목표 없이 계속 놀 때 — 배우는 상자를 건너뛴다) */
export function startRound(seed: number, opened = 0): Round {
  const tape = layTape(opened, seed);
  return {
    seed,
    opened,
    tape,
    cut: 0,
    knife: null,
    finger: null,
    slips: 0,
    slipAt: null,
    slipCause: null,
    slipsBy: [],
    causesBy: [],
    pawAt: null,
    isPawGone: false,
    backAt: null,
    backs: 0,
    ease: 0,
    stroke: 0,
    pressedCut: 0,
    isFromFlag: false,
    movedAt: null,
    strides: [],
    haste: 0,
  };
}

/** 지금 상자에서 선을 벗어나도 되는 폭 — 보이는 테이프 굵기의 절반(굵어진 만큼을 더한 값) */
export function reachOf(round: Round): number {
  return round.tape.reach + round.ease;
}

/** 고양이가 아직 앉아 있으면 그 자리(길이), 아니면 끝없이 멀다 */
export function pawStop(round: Round): number {
  const { paw } = round.tape;
  return paw === null || round.isPawGone ? Infinity : paw;
}

/** 건드린 고양이가 비킬 때가 됐으면(at: 지금, 초) 비키고 true — 한 번만 */
export function shoo(round: Round, at: number): boolean {
  const isDue = round.pawAt !== null && at - round.pawAt >= PAW_SECONDS;
  if (!isDue || pawStop(round) === Infinity) return false;
  round.isPawGone = true;
  return true;
}

// 고양이를 건드렸다: 때를 모르면(at 없음) 바로 비킨다
function poke(round: Round, at: number | undefined) {
  if (at === undefined) round.isPawGone = true;
  else if (round.pawAt === null) round.pawAt = at;
  else shoo(round, at);
}

// 배우는 상자를 아직 한 칸도 안 뜯었으면 반대쪽 끝에서 긋게 뒤집는다
function turnAround(round: Round) {
  round.tape = reversed(round.tape);
  round.knife = pointAt(round.tape.line, 0);
}

// 댄 자리가 처음보다 끝(깃발)에 더 가까운가
function isNearTail(round: Round, spot: Point): boolean {
  const { line } = round.tape,
    head = pointAt(line, 0),
    tail = pointAt(line, line.total);
  return apart(spot, tail) < apart(spot, head);
}

function canTurn(round: Round): boolean {
  return round.tape.isGuided && round.cut === 0;
}

function apart(a: Point, b: Point): number {
  const dx = a.x - b.x,
    dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** 손가락을 댔다(at: 그때, 초 · spot: 댄 자리, 상자 칸). 칼을 잡았으면 true(이미 다른 손가락이 누르고 있으면 못 잡는다).
 * 배우는 상자에서 끝 쪽에 더 가까이 댔으면 그 끝이 처음이 된다 */
export function press(round: Round, finger: number, at?: number, spot?: Point): boolean {
  if (round.finger !== null) return false;
  if (spot && canTurn(round) && isNearTail(round, spot)) turnAround(round);
  round.finger = finger;
  round.knife = pointAt(round.tape.line, round.cut);
  round.stroke = 0;
  round.pressedCut = round.cut;
  round.movedAt = at ?? null;
  round.strides = [];
  round.haste = 0;
  round.isFromFlag = spot !== undefined && isNearTail(round, spot);
  return true;
}

/** 아직 건너뛰지 않은 스티커 가운데 첫 것. 없으면 null */
export function nextSticker(tape: Tape, cut: number): Span | null {
  return tape.stickers.find((sticker) => cut < sticker.to) ?? null;
}

/** 스티커 바로 앞(손을 떼면 건너뛰는 자리)에 칼이 와 있는가 */
export function isAtSticker(tape: Tape, cut: number): boolean {
  const sticker = nextSticker(tape, cut);
  return sticker !== null && cut >= sticker.from - LAND;
}

/** 건너뛰는 자리에 조금 못 미친 데인가 — 여기서 손을 떼는 손은 고리까지 가야 한다는 것을 모른다 */
export function isShortOfSticker(tape: Tape, cut: number): boolean {
  const sticker = nextSticker(tape, cut);
  if (!sticker) return false;
  const land = sticker.from - LAND;
  return cut < land && cut >= land - NEARLY;
}

/** 스티커를 이미 건너뛰었으면 마지막으로 건너뛴 스티커 너머의 자리(길이), 아니면 0 — 건너뛴 데는 다시 붙지 않는다 */
export function hoppedTo(tape: Tape, cut: number): number {
  let hopped = 0;
  for (const sticker of tape.stickers) if (cut >= sticker.to) hopped = sticker.to;
  return hopped;
}

/** 손가락을 뗐다. 뜯은 데는 남지만 끝이 조금 다시 붙는다(배우는 상자는 그대로, 움직이지 않고 톡 건드린 손은 누르기 전 그대로).
 * 스티커 바로 앞에서 뗐으면 건너뛰고 true */
export function lift(round: Round, finger: number): boolean {
  if (round.finger !== finger) return false;
  const { tape, cut } = round,
    isHeld = round.knife !== null,
    sticker = nextSticker(tape, cut),
    isHop = isHeld && isAtSticker(tape, cut),
    floor = hoppedTo(tape, cut),
    stuck = cut - STICK_BACK,
    kept = Math.max(floor, stuck),
    isTap = round.stroke < TAP;
  if (isHop && sticker) round.cut = sticker.to;
  else if (isHeld && isTap) round.cut = round.pressedCut;
  else if (isHeld && !tape.isGuided) round.cut = kept;
  round.finger = null;
  round.knife = null;
  round.strides = [];
  round.haste = 0;
  return isHop;
}

/** 누른 손가락이 (dx, dy)만큼 움직였다(상자 칸의 단위). at 은 그 손길이 온 때(초) — 주지 않으면 빠르기는 보지 않는다 */
export function drag(round: Round, finger: number, dx: number, dy: number, at?: number): Outcome {
  if (round.finger !== finger || !round.knife) return "none";
  const far = Math.hypot(dx, dy),
    pieces = far / STEP,
    steps = Math.ceil(pieces),
    before = round.cut,
    reach = reachOf(round);
  let gap = 0,
    isEnd = false,
    isBumped = false,
    spot: Point = round.knife;
  if (canTurn(round) && round.stroke < FLIP_WITHIN && isBackward(round, dx, dy)) turnAround(round);
  round.stroke += far;
  for (let k = 0; k < steps && !isEnd && !isBumped; k += 1) {
    const { line, isGuided } = round.tape,
      wall = pawStop(round),
      reachable = round.cut + AHEAD,
      upTo = Math.min(reachable, wall);
    spot = { x: round.knife.x + dx / steps, y: round.knife.y + dy / steps };
    const near = nearest(line, spot, upTo, AHEAD),
      isOff = near.gap > reach;
    if (near.along >= wall - PAW_NEAR) {
      // 고양이 앞: 칼이 거기 멈춘다(옆으로 밀려도 삐끗이 아니다)
      round.cut = Math.max(round.cut, near.along);
      round.knife = pointAt(line, round.cut);
      poke(round, at);
      isBumped = true;
      continue;
    }
    if (isOnSticker(round.tape, round.cut, near.along)) return slip(round, spot, "sticker");
    if (isOff && !isGuided && (isFresh(round) || isBackwards(round))) return astray(round, spot);
    if (isOff && !isGuided) return slip(round, spot, "edge");
    round.knife = isOff ? pointAt(line, near.along) : spot;
    round.cut = Math.max(round.cut, near.along);
    gap = isOff ? 0 : near.gap / reach;
    isEnd = round.cut >= line.total - END_SLACK;
  }
  round.haste = hasteOf(round, before, far, at);
  // 끝 고리에 닿았어도 빠르기부터 본다 — 마지막 "살살" 구간을 휙 그어 뜯지 못한다
  if (round.haste > 1) return slip(round, spot, "rush");
  if (isEnd) return open(round);
  if (isBumped) return "bump";
  if (round.cut === before) return "none";
  return gap > CLOSE || round.haste > HASTY ? "close" : "cut";
}

// "살살" 구간에서 칼의 빠르기(한계의 몇 배인가). before 는 이번 손길 전에 뜯겨 있던 데, far 는 이번에 손이 움직인 길이. 구간 밖이면 0.
// 뜯긴 길이가 아니라 손이 간 길이까지만 센다 — 모서리를 안쪽으로 돌면 뜯긴 데가 손보다 앞서 뛰는데, 그것을 빠른 손으로 치면 억울하다.
// 그래서 손이 한계보다 느리면 어디서든 삐끗하지 않는다
function hasteOf(round: Round, before: number, far: number, at: number | undefined): number {
  const last = round.movedAt,
    gentle = round.tape.gentles.find((span) => round.cut > span.from && before < span.to);
  if (at === undefined) return 0;
  round.movedAt = at;
  if (!gentle) {
    round.strides = [];
    return 0;
  }
  const entered = Math.max(before, gentle.from),
    reached = Math.min(round.cut, gentle.to),
    crossed = reached - entered,
    torn = Math.min(crossed, far),
    // 언제 눌렀는지 모르는 첫 손길은 봐준다 — 거기서부터 잰다
    gained = last === null ? 0 : torn;
  if (round.strides.length === 0) round.strides = [{ at: last ?? at, along: 0 }];
  const tail = round.strides[round.strides.length - 1];
  const along = tail.along + gained;
  round.strides = stride(round.strides, at, along);
  return speedOf(round.strides) / GENTLE_SPEED;
}

// 손이 테이프가 뻗는 쪽과 거꾸로 움직였는가
function isBackward(round: Round, dx: number, dy: number): boolean {
  const { line } = round.tape,
    from = pointAt(line, 0),
    to = pointAt(line, 1);
  return dx * (to.x - from.x) + dy * (to.y - from.y) < 0;
}

// 상자를 아직 한 칸도 못 뜯었는가 — 어디서 시작하는지 몰라 엉뚱한 데를 긋는 것은 이때뿐이다.
// 뜯다 만 데서는 봐주지 않는다: 잡은 모서리가 그대로 남으면 마구 휘젓는 손이 모서리마다 조금씩 나아간다
function isFresh(round: Round): boolean {
  return round.cut === 0 && round.pressedCut === 0;
}

// 깃발 쪽을 누르고 거꾸로 긋는 손인가: 처음 자리에서 쥔 칼이 첫 모서리를 잡기 전에 밖으로 나갔다.
// 삐끗해도 처음으로 돌아갈 데라 세지 않아도 얻는 것이 없다 — 왜 틀렸는지 모르는 손에게 처음 자리만 알려 준다
function isBackwards(round: Round): boolean {
  const isUnheld = backTo(round.tape, round.cut) === 0;
  return round.isFromFlag && round.pressedCut === 0 && isUnheld;
}

// 엉뚱한 데서 그었다: 누른 뒤 테이프 밖으로 나갔다. 칼만 놓친다 — 삐끗으로 세지 않고 테이프는 누르기 전 그대로다
function astray(round: Round, spot: Point): Outcome {
  round.cut = round.pressedCut;
  round.knife = null;
  round.slipAt = spot;
  round.strides = [];
  round.haste = 0;
  return "astray";
}

// 아직 건너뛰지 않은 스티커 위로 칼이 올라갔는가
function isOnSticker(tape: Tape, cut: number, along: number): boolean {
  const sticker = nextSticker(tape, cut);
  return sticker !== null && along > sticker.from;
}

/** 삐끗하면 돌아갈 데: 처음부터 cut 까지 그은 손이 마지막으로 잡은 모서리(길이). 잡은 모서리가 없으면 0 */
export function heldAt(marks: readonly number[], cut: number): number {
  let held = 0;
  for (const mark of marks.slice(1, -1)) if (mark + HOLD <= cut) held = mark;
  return held;
}

/** 이 테이프를 cut 까지 그은 손이 삐끗하면 돌아갈 데(길이): 잡은 모서리와 건너뛴 스티커 너머 가운데 더 나아간 쪽 */
export function backTo(tape: Tape, cut: number): number {
  const corner = heldAt(tape.line.marks, cut),
    hopped = hoppedTo(tape, cut);
  return Math.max(corner, hopped);
}

// 삐끗: 테이프가 잡아 둔 데까지 다시 붙는다. 칼은 놓친다.
// 테이프 밖으로 나가 같은 데로 거듭 돌아간 손에게는 이 상자의 테이프가 조금 굵어진다
function slip(round: Round, spot: Point, cause: SlipCause): Outcome {
  const back = backTo(round.tape, round.cut),
    box = round.opened,
    isAgain = cause === "edge" && back === round.backAt,
    fallen = round.slipsBy[box] ?? 0,
    backs = isAgain ? round.backs + 1 : 1,
    turns = backs / STUCK,
    times = Math.floor(turns),
    relief = times * RELIEF,
    wider = Math.min(relief, RELIEF_MOST);
  round.backs = backs;
  round.backAt = cause === "edge" ? back : null;
  round.ease = Math.max(round.ease, wider);
  round.cut = back;
  round.knife = null;
  round.slips += 1;
  round.slipsBy[box] = fallen + 1;
  round.causesBy[box] = cause;
  round.slipAt = spot;
  round.slipCause = cause;
  round.strides = [];
  round.haste = 0;
  return "slip";
}

// 끝까지 그었다: 다음 상자를 놓는다. 칼은 놓는다 — 다음 상자는 다시 눌러서 긋는다
function open(round: Round): Outcome {
  round.opened += 1;
  round.tape = layTape(round.opened, round.seed);
  round.cut = 0;
  round.knife = null;
  round.backAt = null;
  round.backs = 0;
  round.ease = 0;
  round.pawAt = null;
  round.isPawGone = false;
  round.strides = [];
  round.haste = 0;
  return round.opened === GOAL ? "clear" : "open";
}

import type { Point } from "./path";
import { nearest, pointAt } from "./path";
import type { Tape } from "./tapes";
import { GOAL, LAND, layTape } from "./tapes";

// 한 판의 판정. 손가락이 움직인 만큼 칼이 움직이고(누른 자리는 상관없다), 칼이 테이프를 따라간 데까지 뜯긴다.
// 칼이 테이프 밖으로 나가면 삐끗 — 테이프가 마지막으로 제대로 돈 모서리까지 다시 붙는다(모서리가 없으면 처음까지).
// 파손주의 스티커 위는 긋지 못한다(삐끗) — 바로 앞에서 손을 떼면 스티커 너머로 건너뛰고, 다시 누르면 거기서 긋는다.
// 시간은 모른다 — 시계는 Game 이 벽시계로 잰다

/** 손가락이 한 번에 멀리 움직여도 이만큼씩 끊어서 본다(상자 칸) — 빨리 그어도 판정이 같고, 꺾인 데를 건너뛰지 못한다 */
const STEP = 3;
/** 뜯긴 데에서 이만큼 앞까지만 칼이 닿은 것으로 친다 — 꺾인 테이프를 가로질러 다음 줄로 넘어가지 못한다 */
const AHEAD = 12;
/** 긋다가 손을 떼면 테이프가 이만큼 다시 붙는다 — 톡톡 끊어 누르며 조금씩 밀어 가는 손이 이득을 못 본다 */
const STICK_BACK = 20;
/** 모서리를 돌고 이만큼 더 그어야 그 모서리가 잡힌다 — 모서리를 지나쳐 삐끗한 손은 그 앞 모서리로 돌아간다 */
export const HOLD = 30;
/** 끝에서 이만큼 안으로 들어오면 다 그은 것이다 — 끝 고리에 칼이 닿으면 뜯긴다(끝점을 정확히 찍지 않아도 된다) */
const END_SLACK = 6;
/** 테이프 굵기의 이만큼(비율)을 넘게 벗어나면 아슬아슬 */
const CLOSE = 0.72;

/** 손가락이 움직인 결과: 아무 일 없음 · 뜯는 중 · 아슬아슬하게 뜯는 중 · 삐끗(잡은 모서리로) · 상자 하나 뜯음 · 열 개 다 뜯음 */
export type Outcome = "none" | "cut" | "close" | "slip" | "open" | "clear";

/** 삐끗한 까닭: 테이프 밖으로 나갔다 · 파손주의 스티커를 그었다 */
export type SlipCause = "edge" | "sticker";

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
  };
}

/** 손가락을 댔다. 칼을 잡았으면 true(이미 다른 손가락이 누르고 있으면 못 잡는다) */
export function press(round: Round, finger: number): boolean {
  if (round.finger !== null) return false;
  round.finger = finger;
  round.knife = pointAt(round.tape.line, round.cut);
  return true;
}

/** 스티커 바로 앞(손을 떼면 건너뛰는 자리)에 칼이 와 있는가 */
export function isAtSticker(tape: Tape, cut: number): boolean {
  const { sticker } = tape;
  return sticker !== null && cut < sticker.to && cut >= sticker.from - LAND;
}

/** 스티커를 이미 건너뛰었으면 그 너머의 자리(길이), 아니면 0 — 건너뛴 데는 다시 붙지 않는다 */
export function hoppedTo(tape: Tape, cut: number): number {
  const { sticker } = tape;
  return sticker !== null && cut >= sticker.to ? sticker.to : 0;
}

/** 손가락을 뗐다. 뜯은 데는 남지만 끝이 조금 다시 붙는다(배우는 상자는 그대로). 스티커 바로 앞에서 뗐으면 건너뛰고 true */
export function lift(round: Round, finger: number): boolean {
  if (round.finger !== finger) return false;
  const { tape, cut } = round,
    isHeld = round.knife !== null,
    isHop = isHeld && isAtSticker(tape, cut),
    floor = hoppedTo(tape, cut),
    stuck = cut - STICK_BACK,
    kept = Math.max(floor, stuck);
  if (isHop && tape.sticker) round.cut = tape.sticker.to;
  else if (isHeld && !tape.isGuided) round.cut = kept;
  round.finger = null;
  round.knife = null;
  return isHop;
}

/** 누른 손가락이 (dx, dy)만큼 움직였다(상자 칸의 단위) */
export function drag(round: Round, finger: number, dx: number, dy: number): Outcome {
  if (round.finger !== finger || !round.knife) return "none";
  const far = Math.hypot(dx, dy),
    pieces = far / STEP,
    steps = Math.ceil(pieces),
    before = round.cut;
  let gap = 0;
  for (let k = 0; k < steps; k += 1) {
    const { line, reach, isGuided } = round.tape,
      spot: Point = { x: round.knife.x + dx / steps, y: round.knife.y + dy / steps },
      upTo = round.cut + AHEAD,
      near = nearest(line, spot, upTo),
      isOff = near.gap > reach;
    if (isOnSticker(round.tape, round.cut, near.along)) return slip(round, spot, "sticker");
    if (isOff && !isGuided) return slip(round, spot, "edge");
    round.knife = isOff ? pointAt(line, near.along) : spot;
    round.cut = Math.max(round.cut, near.along);
    gap = isOff ? 0 : near.gap / reach;
    if (round.cut >= line.total - END_SLACK) return open(round);
  }
  if (round.cut === before) return "none";
  return gap > CLOSE ? "close" : "cut";
}

// 아직 건너뛰지 않은 스티커 위로 칼이 올라갔는가
function isOnSticker(tape: Tape, cut: number, along: number): boolean {
  const { sticker } = tape;
  return sticker !== null && cut < sticker.to && along > sticker.from;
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

// 삐끗: 테이프가 잡아 둔 데까지 다시 붙는다. 칼은 놓친다
function slip(round: Round, spot: Point, cause: SlipCause): Outcome {
  round.cut = backTo(round.tape, round.cut);
  round.knife = null;
  round.slips += 1;
  round.slipAt = spot;
  round.slipCause = cause;
  return "slip";
}

// 끝까지 그었다: 다음 상자를 놓는다. 칼은 놓는다 — 다음 상자는 다시 눌러서 긋는다
function open(round: Round): Outcome {
  round.opened += 1;
  round.tape = layTape(round.opened, round.seed);
  round.cut = 0;
  round.knife = null;
  return round.opened === GOAL ? "clear" : "open";
}

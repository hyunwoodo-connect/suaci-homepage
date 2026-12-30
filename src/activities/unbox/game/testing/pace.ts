import { seeded } from "@/lib/game-kit/random";

import { GENTLE_SPEED } from "../gentle";
import type { Point } from "../path";
import { pointAt } from "../path";
import type { Round } from "../round";
import { drag, lift, NEXT_BOX_SECONDS, pawStop, press, reachOf, shoo, startRound } from "../round";
import { GOAL } from "../tapes";

import { stopBefore } from "./player";

// 기록을 재는 손: 폰(390×844)에서 테이프를 따라 긋는 손을 시간과 함께 흉내 낸다 — 게임 디렉터가 화면에서 쓰는 손과 같은 식이다.
// 빠르기는 둘 중 하나: 늘 같은 빠르기(speed), 또는 테이프가 굵을수록 빠른 손(lane — 굵기를 lane 초에 지나는 빠르기)

/** 손의 버릇(길이는 화면 px, 시간은 초) */
export interface Pacer {
  /** 늘 같은 빠르기(px/초). lane 이 있으면 쓰지 않는다 */
  speed?: number;
  /** 테이프 굵기만큼 가는 데 걸리는 시간(초) — 작을수록 잘하는 손 */
  lane?: number;
  /** "살살" 구간에서 내는 빠르기 — 한계의 몇 배까지 붙여 긋나(느린 손은 제 빠르기 그대로) */
  gentle: number;
  /** 모서리 근처(cornerZone px 안)에서 느려지는 비율 */
  corner: number;
  cornerZone: number;
  /** 좌우로 출렁이는 폭 · 그 빠르기(Hz) · 잔떨림 */
  wobble: number;
  wobbleHz: number;
  jitter: number;
  /** 손이 튀는 일: 초당 몇 번 · 얼마나 */
  jerkRate: number;
  jerk: number;
  /** 삐끗하고 다시 대기까지 · 다음 상자를 대기까지 · 스티커를 건너뛰어 다시 대기까지 */
  slipPause: number;
  nextPause: number;
  hopPause: number;
}

/** 한 판의 결과 */
export interface Pace {
  seconds: number;
  slips: number;
  /** 상자마다 걸린 시간(초) */
  boxes: number[];
}

/** 아주 천천히 정확히 긋는 손: 초당 80px, 흔들림 없음 */
export const SLOW_EXACT: Pacer = {
  speed: 80,
  gentle: 0.8,
  corner: 1,
  cornerZone: 0,
  wobble: 0,
  wobbleHz: 0,
  jitter: 0,
  jerkRate: 0,
  jerk: 0,
  slipPause: 0.25,
  nextPause: 0.25,
  hopPause: 0.25,
};

/** 잘하는 손 */
export const EXPERT: Pacer = {
  lane: 0.12,
  gentle: 0.85,
  corner: 0.45,
  cornerZone: 26,
  wobble: 2,
  wobbleHz: 2,
  jitter: 1.5,
  jerkRate: 0,
  jerk: 0,
  slipPause: 0.25,
  nextPause: 0.11,
  hopPause: 0.11,
};

/** 서툰 손: 느리고, 출렁이고, 가끔 손이 튄다 */
export const CLUMSY: Pacer = {
  lane: 0.3,
  gentle: 0.7,
  corner: 0.5,
  cornerZone: 30,
  wobble: 6,
  wobbleHz: 1.5,
  jitter: 4,
  jerkRate: 0.25,
  jerk: 16,
  slipPause: 0.8,
  nextPause: 0.5,
  hopPause: 0.5,
};

/** 많이 서툰 손: 서툰 손보다 더 출렁이고 더 자주 튄다 */
export const VERY_CLUMSY: Pacer = { ...CLUMSY, wobble: 8, jitter: 5, jerkRate: 0.4, jerk: 18 };

/** 늘 같은 빠르기(px/초)로 흔들림 없이 긋는 손 — 게임 디렉터가 화면에서 재는 손(초당 420·700px, 쉬는 틈 0.35초)과 같다 */
export function steady(speed: number): Pacer {
  return { ...SLOW_EXACT, speed, gentle: 0.85, slipPause: 0.6, nextPause: 0.35, hopPause: 0.35 };
}

/** "살살" 구간을 모르고 제 빠르기로 긋는 손 */
export function heedless(hand: Pacer): Pacer {
  return { ...hand, gentle: Infinity };
}

/** 390 폭 폰에서 상자 칸 하나의 크기(px) — 상자 윗면(300칸)이 362px 쯤으로 보인다 */
const PHONE_SCALE = 362 / 300;
const TICK = 0.008;
/** "살살" 구간에 이만큼(상자 칸) 못 미친 데서부터 손이 느려진다 — 빗금을 보고 미리 줄인다 */
const BRAKE = 12;
/** 이만큼(초) 지나도 못 깨면 그만둔다 */
const GIVE_UP = 600;

/** 씨앗 seed 의 판을 hand 로 끝까지 긋는다. 같은 씨앗·같은 손이면 늘 같은 기록이다 */
export function playRound(seed: number, hand: Pacer, handSeed = 1): Pace {
  const round = startRound(seed),
    random = seeded(handSeed),
    scale = PHONE_SCALE,
    boxes: number[] = [];
  let seconds = 0,
    boxFrom = 0;
  while (round.opened < GOAL && seconds < GIVE_UP) {
    const before = round.opened;
    seconds += stroke(round, hand, random, scale);
    if (round.opened > before) {
      // 다음 상자가 놓일 때까지는 긋지 못한다
      if (round.opened < GOAL) seconds += NEXT_BOX_SECONDS;
      boxes.push(seconds - boxFrom);
      boxFrom = seconds;
    }
  }
  return { seconds, slips: round.slips, boxes };
}

/** 한 번 대고 긋는다(폰 390×844, 손의 씨앗 1). 그은 뒤 그 판의 마지막 일(삐끗했으면 "slip")을 돌려준다 */
export function strokeOnce(round: Round, hand: Pacer): "slip" | "moved" {
  const scale = PHONE_SCALE,
    before = round.slips;
  stroke(round, hand, seeded(1), scale);
  return round.slips > before ? "slip" : "moved";
}

// 한 번 대고 긋는다: 삐끗하거나, 스티커 앞에서 떼거나, 상자가 뜯길 때까지. 걸린 시간(초)을 돌려준다
function stroke(round: Round, hand: Pacer, random: () => number, scale: number): number {
  const { line, gentles } = round.tape,
    lanePx = reachOf(round) * 2 * scale,
    careful = GENTLE_SPEED * scale * hand.gentle,
    cruise = hand.lane ? lanePx / hand.lane : (hand.speed ?? 100),
    corners = line.marks.slice(1, -1);
  press(round, 1, 0);
  let along = round.cut,
    finger = pointAt(line, along),
    phase = random() * 6.28,
    spent = 0;
  while (spent < GIVE_UP) {
    const stop = stopBefore(round);
    if (along >= stop) {
      lift(round, 1);
      return spent + hand.hopPause;
    }
    spent += TICK;
    const isTurning = corners.some((mark) => Math.abs(mark - along) * scale < hand.cornerZone),
      isGentle = gentles.some((span) => along >= span.from - BRAKE && along < span.to),
      turning = isTurning ? cruise * hand.corner : cruise,
      pace = isGentle ? Math.min(turning, careful) : turning,
      ahead = along + (pace * TICK) / scale,
      // 고양이 앞에서는 비킬 때까지 기다린다
      wall = pawStop(round),
      capped = Math.min(ahead, stop, wall);
    along = Math.min(capped, line.total);
    shoo(round, spent);
    phase += TICK * hand.wobbleHz * 6.28;
    const jerked = random() < hand.jerkRate * TICK ? sign(random) * hand.jerk : 0,
      sway = Math.sin(phase) * hand.wobble + (random() - 0.5) * hand.jitter + jerked,
      next = aside(round, along, sway / scale),
      out = drag(round, 1, next.x - finger.x, next.y - finger.y, spent);
    finger = next;
    if (out === "slip" || out === "astray") {
      lift(round, 1);
      return spent + hand.slipPause;
    }
    if (out === "open" || out === "clear") {
      lift(round, 1);
      return spent + hand.nextPause;
    }
    if (along >= line.total) break;
  }
  lift(round, 1);
  return spent + hand.slipPause;
}

function sign(random: () => number): number {
  return random() < 0.5 ? -1 : 1;
}

// 선 위 along 에서 옆으로 off 만큼 비킨 자리
function aside(round: Round, along: number, off: number): Point {
  const { line } = round.tape,
    here = pointAt(line, along),
    there = pointAt(line, along + 4),
    dx = there.x - here.x,
    dy = there.y - here.y,
    length = Math.hypot(dx, dy) || 1;
  return { x: here.x - (dy / length) * off, y: here.y + (dx / length) * off };
}

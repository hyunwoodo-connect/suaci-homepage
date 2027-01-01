import type { Rng } from "@/lib/game-kit/random";
import { pick } from "@/lib/game-kit/random";

import { SKIPS } from "../goal";

// 한 판의 박자표: 줄이 한 바퀴 도는 시간을 쉰 바퀴만큼 적는다. 어려움은 빠르기에서만 온다.
// 빠르기는 조금씩만 바뀌거나(두 바퀴 앞서 곰이 알린다), 줄을 머리 위에 세우고 "하나 둘"을 센 다음에 바뀐다. 그림을 모른다

/** 곰이 알리는 것: 빨라진다 · 느려진다 · 마지막이다 */
export type Call = "speed" | "slow" | "finale";

/** 줄 한 바퀴 */
export interface Beat {
  /** 이 바퀴가 도는 시간(초) */
  period: number;
  /** 줄을 머리 위에 세우고 "하나 둘"을 센 다음에 돈다 */
  isCounted: boolean;
  /** 이 바퀴에서 알리는 것 — 빠르기는 두 바퀴 뒤부터 바뀐다(세고 도는 줄은 바로) */
  call: Call | null;
  /** 옥상의 분위기(0~3) */
  mood: number;
  /** 이 바퀴에 동료가 끼러 온다 */
  hasGuest: boolean;
  /** 마지막 구간이다 */
  isFinal: boolean;
}

/** 줄을 머리 위까지 드는 시간 · 들고 숨을 고르는 시간(초) */
export const RISE = 0.3,
  PAUSE = 0.25;
/** 처음의 빠르기(한 바퀴, 초) */
export const FIRST = 0.86;
/** 처음 빨라진 뒤의 빠르기(초) */
const AFTER = 0.68;
/** 한 번도 안 걸린 판의 길이(초) — 어느 판이나 같다 */
export const WHOLE = 38.5;
/** 쉬어 가는 구간의 빠르기(초)와, 그 빠르기가 판의 길이에 미치는 바퀴 수 */
const REST = 0.95,
  RESTED = 6;
/** 알리고 나서 그대로 도는 바퀴 수 */
const WARNED = 2;
/** 가운데 세 구간의 차례: 쉬어 가는 구간은 조인 다음에 온다 */
const ORDERS = [
  ["rush", "rest", "sway"],
  ["sway", "rest", "rush"],
  ["rush", "sway", "rest"],
  ["sway", "rush", "rest"],
] as const;
type Part = (typeof ORDERS)[number][number];

/** 한 판의 박자표. 처음 두 구간과 마지막 구간은 늘 같고, 가운데 세 구간의 차례와 빠르기가 판마다 다르다 */
export function chartOf(rng: Rng): Beat[] {
  const order = pick(ORDERS, rng),
    sway = rng() * 0.04 - 0.02,
    open = opening(),
    close = finale();
  let rest = REST,
    beats: Beat[] = [];
  // 쉬어 가는 구간의 빠르기로 판의 길이를 맞춘다 — 판의 운으로 기록이 갈리지 않는다
  for (let i = 0; i < 9; i += 1) {
    const middle = middleOf(order, sway, rest);
    beats = [...open, ...middle, ...close];
    rest += (WHOLE - lengthOf(beats)) / RESTED;
  }
  if (beats.length !== SKIPS) throw new Error(`skip-rope: ${beats.length} beats`);
  return beats;
}

/** 한 번도 안 걸리고 넘는 데 걸리는 시간(초): 첫 손짓부터 마지막 줄까지 */
export function lengthOf(beats: readonly Beat[]): number {
  let sum = 0,
    last = 0;
  for (const [i, beat] of beats.entries()) {
    const rise = i === 0 ? RISE : last / 2 + PAUSE;
    sum += beat.isCounted ? rise + beat.period * 2 : beat.period;
    last = beat.period;
  }
  return sum;
}

/* ─── 내부 ─────────────────────────── */

function beatOf(period: number, mood: number): Beat {
  return { period, isCounted: false, call: null, mood, hasGuest: false, isFinal: false };
}

// 배우는 구간(세고 시작해 느리게 여섯) + 처음 빨라지는 구간(첫 동료가 온다)
function opening(): Beat[] {
  const slow = Array.from({ length: 6 }, () => beatOf(FIRST, 0)),
    quick = slide(FIRST, AFTER, 0.03, 10, 1);
  slow[0].isCounted = true;
  quick[0].call = "speed";
  quick[0].hasGuest = true;
  return [...slow, ...quick];
}

// 마지막 여덟: 세고 시작해 가장 빠르게, 끝으로 갈수록 더 빠르게
function finale(): Beat[] {
  const beats = slide(0.52, 0.46, 0.01, 8, 3);
  for (const beat of beats) beat.isFinal = true;
  beats[0].isCounted = true;
  beats[0].call = "finale";
  return beats;
}

function middleOf(order: readonly Part[], sway: number, rest: number): Beat[] {
  const out: Beat[] = [];
  let pace = AFTER;
  for (const part of order) {
    const beats = partOf(part, pace, sway, rest);
    pace = beats[beats.length - 1].period;
    out.push(...beats);
  }
  return out;
}

function partOf(part: Part, pace: number, sway: number, rest: number): Beat[] {
  if (part === "rush") {
    // 몰아치기: 조금씩 빨라져 그대로 달린다
    const quick = 0.58 + sway,
      beats = slide(pace, quick, 0.03, 9, 2);
    beats[0].call = "speed";
    return beats;
  }
  if (part === "sway") {
    // 늘어졌다 당겨지기: 두 바퀴 느려졌다가 제 빠르기로 돌아온다
    const slow = pace + 0.1 + sway,
      beats = [...slide(pace, slow, 0.05, 5, 2), ...slide(slow, pace, 0.05, 3, 2, 0)];
    beats[0].call = "slow";
    beats[3].call = "speed";
    return beats;
  }
  // 쉬어 가기: 줄을 세우고 느리게 넷, 그다음 성큼성큼 빨라진다. 둘째 동료가 온다
  const beats = [...slide(rest, rest, 0, 2, 2), ...slide(rest, 0.65, 0.06, 7, 2)];
  beats[0].isCounted = true;
  beats[0].call = "slow";
  beats[0].hasGuest = true;
  beats[2].call = "speed";
  return beats;
}

// from 에서 to 까지 한 바퀴에 step 씩 다가가는 count 바퀴. 앞의 warned 바퀴는 그대로 돈다
function slide(
  from: number,
  to: number,
  step: number,
  count: number,
  mood: number,
  warned = WARNED,
): Beat[] {
  const out: Beat[] = [];
  let pace = from;
  for (let i = 0; i < count; i += 1) {
    if (i >= warned) {
      const up = pace + step,
        down = pace - step,
        slower = Math.min(to, up),
        quicker = Math.max(to, down);
      pace = to > pace ? slower : quicker;
    }
    const beat = beatOf(pace, mood);
    out.push(beat);
  }
  return out;
}

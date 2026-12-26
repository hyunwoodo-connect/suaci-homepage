import type { Round, RoundEvent } from "../round";
import { startRound, stepRound, tapRound } from "../round";
import type { Side } from "../rules";

// 사람 모형: 판정만 돌려 한 판이 얼마나 걸리는지 잰다(화면 없이). 손의 빠르기·틀리는 정도는 가정이다

/** 사람 하나의 손 */
export interface Hands {
  /** 보고 누르기까지(초)와 그 흔들림 */
  react: number;
  jitter: number;
  /** 옹이 쪽을 잘못 누르는 비율 */
  slip: number;
  /** 젖은 통나무가 돌기 전의 쪽을 보고 누르는 비율·다람쥐를 못 참고 누르는 비율 */
  fooled: number;
  hasty: number;
  /** 통나무가 오는 시간 가운데 미리 보고 생각하는 데 쓰는 몫(0..1) */
  lead: number;
}

/** 잘하는 사람 · 보통 · 서툰 사람 */
export const SKILLED: Hands = {
  react: 0.4,
  jitter: 0.07,
  slip: 0.025,
  fooled: 0.04,
  hasty: 0.03,
  lead: 1,
};
/** 보통 사람 */
export const AVERAGE: Hands = {
  react: 0.72,
  jitter: 0.16,
  slip: 0.08,
  fooled: 0.22,
  hasty: 0.18,
  lead: 0.6,
};
/** 서툰 사람 */
export const CLUMSY: Hands = {
  react: 1.05,
  jitter: 0.28,
  slip: 0.16,
  fooled: 0.4,
  hasty: 0.32,
  lead: 0.3,
};

/** 한 판의 결과 */
export interface Played {
  seconds: number;
  round: Round;
  /** 칠 수 있는데 손이 안 온 시간이 아니라, 통나무가 없어 기다린 시간(초) */
  idle: number;
}

const STEP = 1 / 60;
/** 이보다 오래 걸리면 못 깬 것으로 친다(초) */
const GIVE_UP = 400;

/** 씨앗이 같으면 같은 결과를 내는 주사위 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 그 손으로 한 판 */
export function play(hands: Hands, seed: number): Played {
  const rand = seeded(seed * 7919 + 13);
  const round = startRound(seed);
  let time = 0,
    idle = 0,
    tapAt = pause(hands, rand),
    side = pick(round, hands, rand),
    lastTap = -1;
  const plan = (from: number, scale = 1) => {
    tapAt = Math.max(from + pause(hands, rand) * scale, lastTap + 0.14);
    side = pick(round, hands, rand);
  };
  const react = (events: readonly RoundEvent[]) => {
    for (const event of events) {
      const { type } = event;
      if (type === "arrive") {
        const isSquirrel = event.log.kind === "squirrel",
          isHasty = rand() < hands.hasty;
        // 다람쥐는 떠날 때까지 기다린다(못 참는 사람은 그냥 친다)
        if (isSquirrel && !isHasty) tapAt = Infinity;
        else plan(time + event.seconds * (1 - hands.lead));
      }
      if (type === "leave" && tapAt === Infinity) plan(time, 0.5);
      if (type === "crack") plan(time, 0.3);
      if (type === "stuck") plan(time + 0.6, 0.6);
      if (type === "scare") plan(time + 0.75, 0.6);
    }
  };
  while (round.phase !== "done" && time < GIVE_UP) {
    if (time >= tapAt) {
      lastTap = time;
      tapAt = Infinity;
      const events = tapRound(round, side);
      react(events);
    }
    if (round.phase === "arrive" && round.held !== 0) idle += STEP;
    const events = stepRound(round, STEP);
    react(events);
    time += STEP;
  }
  return { seconds: time, round, idle };
}

/** 완벽한 손: 늘 미리, 늘 맞는 쪽을, 다람쥐는 떠나는 순간에 */
export function playPerfect(seed: number, step = STEP): Played {
  const round = startRound(seed);
  let time = 0,
    idle = 0;
  while (round.phase !== "done" && time < GIVE_UP) {
    const side: Side = round.log.knot === 1 ? -1 : 1,
      isPerched = round.log.kind === "squirrel";
    if (round.held === 0 && !isPerched) tapRound(round, side);
    if (round.phase === "arrive") idle += step;
    stepRound(round, step);
    time += step;
  }
  return { seconds: time, round, idle };
}

/** 마구 누르는 손(초당 rate 번). sides: 번갈아(null)·한쪽만 */
export function playMash(seed: number, rate: number, only: Side | null): Played {
  const round = startRound(seed);
  let time = 0,
    taps = 0;
  while (round.phase !== "done" && time < GIVE_UP) {
    if (time * rate >= taps) {
      const turn: Side = taps % 2 === 0 ? -1 : 1;
      tapRound(round, only ?? turn);
      taps += 1;
    }
    stepRound(round, STEP);
    time += STEP;
  }
  return { seconds: time, round, idle: 0 };
}

/** 가운데 값과 아흔째 백분위 */
export function spread(values: readonly number[]): { median: number; p90: number; min: number } {
  const sorted = [...values].sort((a, b) => a - b),
    middle = Math.floor(sorted.length / 2),
    high = Math.floor(sorted.length * 0.9);
  return { median: sorted[middle], p90: sorted[high], min: sorted[0] };
}

/* ─── 내부 ─────────────────────────── */

function pause(hands: Hands, rand: () => number): number {
  const sway = (rand() + rand() - 1) * hands.jitter;
  return Math.max(0.12, hands.react + sway);
}

// 누를 쪽: 옹이의 반대쪽. 가끔 틀리고, 젖은 통나무는 돌기 전의 쪽에 속기도 한다
function pick(round: Round, hands: Hands, rand: () => number): Side {
  const { log } = round;
  const any: Side = rand() < 0.5 ? -1 : 1;
  if (log.knot === 0) return any;
  const right: Side = log.knot === 1 ? -1 : 1;
  const isFooled = log.kind === "wet" && round.phase !== "ready" && rand() < hands.fooled;
  if (isFooled || rand() < hands.slip) return log.knot;
  return right;
}

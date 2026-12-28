import { farEnd } from "../graph";
import type { Rng } from "../rng";
import { pick, seeded } from "../rng";
import type { Round } from "../round";
import {
  drag,
  freeLines,
  guideLine,
  isCleared,
  isHinting,
  lift,
  press,
  startRound,
} from "../round";
import type { Sky } from "../sky";

// 사람 모형. 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다. 손은 별의 한가운데에서 한가운데로 곧게 긋는다

/** 손 하나 */
export interface Hand {
  /** 별자리를 보고 첫 손을 대기까지(ms): 밑값 + 선 하나마다 */
  lookMs: number;
  lookPerLineMs: number;
  /** 선 하나를 긋는 데(ms) */
  lineMs: number;
  /** 틀린 것을 알아채는 데(ms) */
  reactMs: number;
  /** 몇 걸음 앞까지 보고 막히는 선을 피하나. 0 = 갈 수 있는 선을 아무거나, Infinity = 끝까지 읽는다 */
  foresight: number;
  /** 시작할 별을 스스로 찾나(아니면 알려 줄 때까지 아무 별이나 누른다) */
  findsStart: boolean;
}

/** 읽는 손(자동 손의 빠르기): 시작 별을 찾고 길을 끝까지 읽은 뒤 긋는다 */
export const SKILLED: Hand = {
  lookMs: 500,
  lookPerLineMs: 110,
  lineMs: 240,
  reactMs: 250,
  foresight: Infinity,
  findsStart: true,
};
/** 읽는 사람(추정): 같은 손인데 길을 읽는 데 사람만큼 걸린다 */
export const SKILLED_PERSON: Hand = { ...SKILLED, lookMs: 800, lookPerLineMs: 380, lineMs: 300 };
/** 서툰 손: 규칙을 모르고 느리다. 두 걸음 앞까지만 보고, 시작 별은 알려 줘야 안다 */
export const CLUMSY: Hand = {
  lookMs: 1100,
  lookPerLineMs: 60,
  lineMs: 520,
  reactMs: 600,
  foresight: 2,
  findsStart: false,
};
/** 아무 선이나 긋는 빠른 손: 보지 않고 바로 누르고, 갈림길마다 갈 수 있는 선을 아무거나 빠르게 긋는다 */
export const RUSHING: Hand = {
  lookMs: 150,
  lookPerLineMs: 0,
  lineMs: 180,
  reactMs: 100,
  foresight: 0,
  findsStart: false,
};
/** 시작 별만 아는 빠른 손: 홀수 별 규칙은 알지만 길은 안 읽는다 */
export const RUSHING_FROM_START: Hand = { ...RUSHING, findsStart: true };

/** 한 판의 결과 */
export interface Run {
  isCleared: boolean;
  seconds: number;
  slips: number;
}

/** 손 하나가 한 판을 논다(limit 초를 넘기면 그만둔다) */
export function playHand(hand: Hand, seed: number, limit = 600): Run {
  const rng = seeded(seed),
    round = startRound(rng, 0);
  let now = 0,
    slips = 0;
  while (!isCleared(round) && now < limit * 1000) {
    now = Math.max(now, round.lockedUntil);
    // 첫 별자리는 시계가 돌기 전에 본다
    if (round.done > 0 || slips > 0)
      now += hand.lookMs + hand.lookPerLineMs * round.sky.lines.length;
    const first = firstStar(hand, round, now, rng);
    if (press(round, 1, round.sky.stars[first], now) !== "start") continue;
    let at = first;
    while (round.finger !== null) {
      // 들어오는 일방통행뿐인 별을 눌렀으면 갈 데가 없다 — 떼고 다른 별을 누른다(벌은 없다)
      if (freeLines(round, at).length === 0) {
        lift(round, 1, now);
        break;
      }
      const next = nextStar(hand, round, at, now, rng);
      now += hand.lineMs;
      const stroke = drag(round, 1, round.sky.stars[at], round.sky.stars[next], now);
      at = next;
      if (stroke.slip) {
        slips += 1;
        now += hand.reactMs;
      }
    }
  }
  return { isCleared: isCleared(round), seconds: now / 1000, slips };
}

/** 보지 않고 마구 긋는 손: 아무 별이나 누르고 0.11초마다 아무 별로나 간다 */
export function playScribble(seed: number, limit: number): Run {
  const rng = seeded(seed),
    round = startRound(rng, 0);
  let now = 0,
    slips = 0;
  while (!isCleared(round) && now < limit * 1000) {
    now = Math.max(now, round.lockedUntil) + 150;
    const { stars } = round.sky;
    let at = pick(stars, rng);
    if (press(round, 1, at, now) !== "start") continue;
    while (round.finger !== null) {
      const next = pick(stars, rng);
      now += 110;
      const stroke = drag(round, 1, at, next, now);
      at = next;
      if (stroke.slip) slips += 1;
    }
  }
  return { isCleared: isCleared(round), seconds: now / 1000, slips };
}

/** 별 하나를 누른 채 가만히 있는 손 */
export function playIdle(seed: number, seconds: number): Run {
  const round = startRound(seeded(seed), 0);
  const spot = round.sky.stars[0];
  press(round, 1, spot, 0);
  for (let now = 16; now < seconds * 1000; now += 16) drag(round, 1, spot, spot, now);
  lift(round, 1, seconds * 1000);
  return { isCleared: isCleared(round), seconds, slips: 0 };
}

/** 별자리를 한 번에 그리는 길 하나(별의 순서) */
export function readRoute(sky: Sky): number[] {
  const { lines, oneWay, starts } = sky;
  const taken = lines.map(() => false);
  const route = [starts[0]];
  const search = (): boolean => {
    if (route.length === lines.length + 1) return true;
    const at = route[route.length - 1];
    for (let index = 0; index < lines.length; index += 1) {
      const other = farEnd(lines[index], oneWay[index], at);
      if (taken[index] || other === null) continue;
      taken[index] = true;
      route.push(other);
      if (search()) return true;
      route.pop();
      taken[index] = false;
    }
    return false;
  };
  if (!search()) throw new Error("그릴 수 없는 별자리");
  return route;
}

/** 중앙값·가장 빠른 값·가장 느린 값 */
export function spread(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    min: sorted[0],
    median: sorted[Math.floor(sorted.length / 2)],
    max: sorted[sorted.length - 1],
  };
}

/* ─── 내부 ─────────────────────────── */

function firstStar(hand: Hand, round: Round, now: number, rng: Rng): number {
  const { sky } = round;
  if (round.trail.length > 0) return round.trail[round.trail.length - 1];
  if (hand.findsStart || isHinting(round, now)) return pick(sky.starts, rng);
  return Math.floor(rng() * sky.stars.length);
}

// 짚어 주는 선이 있으면 그 선. 없으면 갈 수 있는 선 가운데, 손이 보는 걸음 안에서 막히지 않는 선을 아무거나(다 막히면 아무 선)
function nextStar(hand: Hand, round: Round, at: number, now: number, rng: Rng): number {
  const { sky } = round,
    open = freeLines(round, at),
    safe = open.filter((line) => survives(sky, round.taken, at, line, hand.foresight)),
    guessed = pick(safe.length > 0 ? safe : open, rng),
    line = guideLine(round, now) ?? guessed,
    other = farEnd(sky.lines[line], sky.oneWay[line], at);
  if (other === null) throw new Error("갈 수 없는 선을 골랐다");
  return other;
}

// 이 선을 긋고도 depth 걸음을 더 갈 수 있나(그 안에 다 그리면 된 것이다)
function survives(
  sky: Sky,
  taken: readonly boolean[],
  at: number,
  line: number,
  depth: number,
): boolean {
  const after = taken.map((isTaken, index) => isTaken || index === line),
    here = farEnd(sky.lines[line], sky.oneWay[line], at);
  if (here === null) return false;
  if (depth <= 0 || after.every(Boolean)) return true;
  return sky.lines.some((next, index) => {
    const isOpen = !after[index] && farEnd(next, sky.oneWay[index], here) !== null;
    return isOpen && survives(sky, after, here, index, depth - 1);
  });
}

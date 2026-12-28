import type { Rng } from "../rng";
import { pick, seeded } from "../rng";
import type { Round } from "../round";
import { drag, freeLines, isCleared, isHinting, lift, press, startRound } from "../round";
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
  /** 길을 미리 읽나(아니면 갈림길마다 아무 선이나 고른다) */
  isReading: boolean;
}

/** 잘하는 손: 홀수 별을 찾아 길을 읽고 긋는다 */
export const SKILLED: Hand = {
  lookMs: 500,
  lookPerLineMs: 110,
  lineMs: 240,
  reactMs: 250,
  isReading: true,
};
/** 서툰 손: 규칙을 모르고 해 보면서 긋는다 */
export const CLUMSY: Hand = {
  lookMs: 1100,
  lookPerLineMs: 60,
  lineMs: 520,
  reactMs: 600,
  isReading: false,
};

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
    const route = hand.isReading ? readRoute(round.sky) : null;
    const first = route ? route[0] : guessStart(round, rng);
    if (press(round, 1, round.sky.stars[first], now) !== "start") continue;
    let at = first;
    for (let step = 1; round.finger !== null; step += 1) {
      const next = route ? route[step] : guessNext(round, at, rng);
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
  const { lines, starts } = sky;
  const taken = lines.map(() => false);
  const route = [starts[0]];
  const search = (): boolean => {
    if (route.length === lines.length + 1) return true;
    const at = route[route.length - 1];
    for (let index = 0; index < lines.length; index += 1) {
      const [a, b] = lines[index];
      if (taken[index] || (a !== at && b !== at)) continue;
      taken[index] = true;
      route.push(a === at ? b : a);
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

function guessStart(round: Round, rng: Rng): number {
  if (isHinting(round)) return pick(round.sky.starts, rng);
  return Math.floor(rng() * round.sky.stars.length);
}

function guessNext(round: Round, at: number, rng: Rng): number {
  const line = pick(freeLines(round, at), rng),
    [a, b] = round.sky.lines[line];
  return a === at ? b : a;
}

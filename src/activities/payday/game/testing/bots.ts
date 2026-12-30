import { seeded } from "@/lib/game-kit/random";

import type { Round } from "../round";
import { beginRound, startRound, stepRound } from "../round";
import { CATCH_Y, KINDS, LATE_CATCH } from "../rules";

import { PAYDAY_GOAL } from "../../goal";

// 판정만으로 한 판을 돌려 보는 손들: 다 받는 손·가만히 있는 손·마구 흔드는 손·실수 섞인 보통 손

/** 한 걸음(초) — 화면이 60번 그리는 것과 같게 */
export const FRAME = 1 / 60;

/** 손 하나: 지금 판을 보고 가고 싶은 가로 자리를 정한다 */
export type Bot = (round: Round) => number;

/** 한 판의 결과 */
export interface Played {
  /** 깬 때(초). 못 깼으면 null */
  clearedAt: number | null;
  round: Round;
}

/** 그 손으로 한 판을 limit 초까지 돌린다 */
export function play(
  seed: number,
  bot: Bot,
  limit: number,
  goal: number | null = PAYDAY_GOAL.count,
): Played {
  const round = startRound(goal, seed);
  beginRound(round);
  while (round.time < limit) {
    const wanted = bot(round);
    const events = stepRound(round, wanted, FRAME);
    if (events.some((event) => event.type === "clear")) return { clearedAt: round.time, round };
  }
  return { clearedAt: null, round };
}

/** 가장 먼저 닿을 받을 것의 자리(없으면 지금 자리) */
export function nextGoodX(round: Round, takesBait = false): number {
  let best = round.heroX,
    soonest = Infinity;
  for (const item of round.items) {
    if (KINDS[item.kind].isBad || item.y < CATCH_Y - LATE_CATCH * 0.5) continue;
    if (item.isBait && !takesBait) continue;
    if (item.isSpill && item.vy > 0) continue;
    const speed = item.isSpill ? -item.vy : item.speed,
      left = (item.y - CATCH_Y) / Math.max(0.1, speed);
    if (left >= soonest) continue;
    soonest = left;
    best = item.isSpill ? item.x + item.vx * Math.max(0, left) : item.landX;
  }
  return best;
}

/** 길만 따라가는 손: 늘 길 위의 다음 받을 것 밑에 가 있다(덤은 보내 준다) */
export const perfect: Bot = (round) => nextGoodX(round);

/** 욕심내는 빈틈없는 손: 길 밖의 덤까지 다 다녀온다 — 가장 빠른 길 */
export const greedy: Bot = (round) => nextGoodX(round, true);

/** 가만히 서 있는 손 */
export const still: Bot = () => 0;

/** 마구 흔드는 손 */
export const shaker: Bot = (round) => Math.sin(round.time * 11) * 1.75;

/** 보통 사람의 손: 보고 움직이기까지 늦고, 손이 느리고, 조금 빗나가고, 가끔 한눈을 판다. takesBait: 길 밖의 덤도 노린다 */
export function human(seed: number, skill = 0.5, takesBait = false): Bot {
  const rand = seeded(seed * 7919 + 13);
  const lag = Math.round((0.34 - skill * 0.2) / FRAME),
    handSpeed = 2.4 + skill * 2.6,
    wobble = 0.3 - skill * 0.2,
    lapse = 0.16 - skill * 0.13;
  const seen: number[] = [];
  let hand = 0,
    awayUntil = 0;
  return (round) => {
    seen.push(nextGoodX(round, takesBait));
    if (seen.length > lag + 1) seen.shift();
    if (rand() < lapse * FRAME) awayUntil = round.time + 0.5 + rand() * 0.5;
    if (round.time < awayUntil) return hand;
    const aim = seen[0] + Math.sin(round.time * 2.7 + seed) * wobble;
    const step = handSpeed * FRAME,
      gap = aim - hand;
    hand += Math.max(-step, Math.min(step, gap));
    return hand;
  };
}

/** 길을 잘 따라가다가 정해진 때마다 한 번씩 고지서를 맞는 손(실수의 값을 재는 데 쓴다) */
export function fumbling(times: readonly number[]): Bot {
  let done = 0;
  return (round) => {
    if (round.hits > done) done = round.hits;
    if (done >= times.length || round.time < times[done]) return nextGoodX(round);
    let nearest = round.heroX,
      lowest = Infinity;
    for (const item of round.items) {
      if (!KINDS[item.kind].isBad || item.y < CATCH_Y || item.y >= lowest) continue;
      lowest = item.y;
      nearest = item.landX;
    }
    return nearest;
  };
}

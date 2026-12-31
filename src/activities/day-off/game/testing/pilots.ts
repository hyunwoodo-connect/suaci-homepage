import { seeded } from "@/lib/game-kit/random";

import { pathAt } from "../course";
import type { Flight } from "../flight";
import { startFlight, stepFlight } from "../flight";

// 판정만 돌려 보는 조종사들: 빈틈없는 손과, 늦게 보고 잘못 보고 가끔 넋을 놓는 사람 모형

/** 한 걸음(초) */
export const DT = 1 / 60;

/** 사람의 솜씨 */
export interface Skill {
  /** 손이 다시 정하기까지(초) */
  react: number;
  /** 길의 높이를 잘못 보는 정도(m) */
  blur: number;
  /** 넋을 놓는 일(초당 번)과 그 길이(초) */
  lapses: number;
  lapseSeconds: number;
}

/** 잘하는 사람 · 보통 사람 · 서툰 사람 · 많이 서툰 사람 */
export const GOOD: Skill = { react: 0.1, blur: 0.3, lapses: 0.03, lapseSeconds: 0.4 },
  FAIR: Skill = { react: 0.2, blur: 0.62, lapses: 0.11, lapseSeconds: 0.6 },
  POOR: Skill = { react: 0.3, blur: 0.95, lapses: 0.2, lapseSeconds: 0.8 },
  LOST: Skill = { react: 0.4, blur: 1.3, lapses: 0.3, lapseSeconds: 1 };

/** 앞을 내다보는 거리(m) */
const LEAD = 1.6;

/** 길을 빈틈없이 따라가려면 지금 눌러야 하나 */
export function shouldHold(flight: Flight, error = 0): boolean {
  const target = pathAt(flight.course, flight.x + LEAD) + error,
    coming = flight.y + flight.slope * LEAD;
  return target > coming;
}

/** 빈틈없는 손으로 깰 때까지(또는 limit 초까지) 난다 */
export function flyPerfect(goal: number | null, limit: number, course = 1): Flight {
  const flight = startFlight(goal, course);
  while (flight.time < limit && !flight.isCleared) {
    flight.isHolding = shouldHold(flight);
    stepFlight(flight, DT);
  }
  return flight;
}

/** 길 밖의 금빛 도장까지 다녀오는 가장 욕심 많은 손으로 난다 */
export function flyGreedy(goal: number | null, limit: number): Flight {
  const flight = startFlight(goal);
  while (flight.time < limit && !flight.isCleared) {
    const lure = flight.course.stamps.find(
      (stamp) => stamp.isGold && stamp.x > flight.x - 0.2 && stamp.x < flight.x + 4.2,
    );
    const path = pathAt(flight.course, flight.x + LEAD),
      pull = lure ? Math.sign(lure.y - path) * Math.max(0, Math.abs(lure.y - path) - 0.8) : 0;
    flight.isHolding = shouldHold(flight, pull);
    stepFlight(flight, DT);
  }
  return flight;
}

/** 사람 모형으로 깰 때까지(또는 limit 초까지) 난다 */
export function flyHuman(skill: Skill, seed: number, goal: number, limit = 300): Flight {
  const flight = startFlight(goal, seed),
    rand = seeded(seed);
  let decideIn = 0,
    lapse = 0,
    error = 0;
  while (flight.time < limit && !flight.isCleared) {
    decideIn -= DT;
    lapse -= DT;
    if (lapse <= 0 && rand() < skill.lapses * DT) lapse = skill.lapseSeconds * (0.5 + rand());
    if (decideIn <= 0 && lapse <= 0) {
      decideIn = skill.react * (0.7 + rand() * 0.6);
      // 잘못 본 것은 한동안 이어진다
      const fresh = (rand() + rand() + rand() - 1.5) * 2 * skill.blur;
      error = error * 0.6 + fresh * 0.8;
      flight.isHolding = shouldHold(flight, error);
    }
    stepFlight(flight, DT);
  }
  return flight;
}

/** 가운데 값과 아홉째 열째 값 */
export function spread(values: number[]): {
  median: number;
  p90: number;
  min: number;
  max: number;
} {
  const sorted = [...values].sort((a, b) => a - b),
    at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  return { median: at(0.5), p90: at(0.9), min: sorted[0], max: sorted[sorted.length - 1] };
}

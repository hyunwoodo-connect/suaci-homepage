import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import type { Hoop, Way } from "./rules";
import { Round } from "./rules";

// 테스트의 손 모형: 처진 후프를 찾아 쓸어 주는 손(잘하는·보통·서툰)과 규칙을 모르는 손

const DT = 1 / 60;

/** 쓸어 주는 손의 솜씨 */
export interface Skill {
  /** 몸에 걸어 두려는 수 */
  greed: number;
  /** 힘이 이보다 빠진 후프를 알아본다(0~1) */
  notice: number;
  /** 알아보고 쓸기까지(초)와 그 흔들림 */
  react: number;
  jitter: number;
  /** 반대로 쓰는 몫 · 딴 데를 보느라 한 번 쉬는 몫 */
  wrong: number;
  lapse: number;
}

/** 한 판의 결과 */
export interface Played {
  seconds: number;
  misses: number;
}

/** 그 솜씨로 깬 시간(초)과 떨어뜨린 수. 못 깨면 Infinity */
export function playWith(seed: number, skill: Skill, limit = 240): Played {
  const round = begun(seed),
    other = seed + 4096,
    rand = seeded(other);
  let wait = 0,
    next: Hoop | "cat" | null = null;
  for (let clock = 0; clock < limit; clock += DT) {
    round.advance(DT);
    if (round.isClear) return { seconds: clock, misses: round.misses };
    wait -= DT;
    if (wait > 0) continue;
    if (next === "cat") round.toss();
    else if (next) {
      const isWrong = rand() < skill.wrong,
        way = isWrong ? flip(next.way) : next.way;
      round.flick(next.slot, way, 0.7);
    }
    next = choose(round, skill);
    const shake = (rand() - 0.5) * 2 * skill.jitter,
      pause = rand() < skill.lapse ? 0.9 : 0;
    wait = next ? skill.react + shake + pause : 0.05;
  }
  return { seconds: Infinity, misses: round.misses };
}

/** 첫 쓸기 뒤로 every 초마다 아무 후프나 아무 쪽으로 쓸고, 고양이도 되는대로 누르는 손 */
export function playBlind(seed: number, every: number, limit: number): number {
  const round = begun(seed),
    other = seed + 4096,
    rand = seeded(other);
  let next = every;
  for (let clock = 0; clock < limit; clock += DT) {
    round.advance(DT);
    if (round.isClear) return clock;
    if (clock < next) continue;
    next += every;
    const spots = round.hoops.length + 1,
      pick = rand() * spots,
      roll = Math.floor(pick),
      hoop = round.hoops.at(roll);
    if (roll === round.hoops.length || !hoop) round.toss();
    else {
      const way = rand() < 0.5 ? 1 : -1;
      round.flick(hoop.slot, way, 0.7);
    }
  }
  return Infinity;
}

/* ─── 내부 ─────────────────────────── */

function begun(seed: number): Round {
  const rng: Rng = seeded(seed),
    round = new Round(rng);
  round.begin(1);
  return round;
}

function flip(way: Way): Way {
  return way === 1 ? -1 : 1;
}

// 가장 급한 후프, 급한 것이 없으면 욕심껏 하나 더
function choose(round: Round, { notice, greed }: Skill): Hoop | "cat" | null {
  const landed = round.hoops.filter((hoop) => hoop.flight <= 0),
    [weakest] = landed.sort((a, b) => a.vigor - b.vigor);
  if (weakest && weakest.vigor < notice) return weakest;
  return round.isOffering && round.hoops.length < greed ? "cat" : null;
}

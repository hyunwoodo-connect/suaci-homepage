import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import type { Happening } from "./rules";
import { LEAD, Round } from "./rules";

// 테스트의 손 모형: 박자를 듣고 뛰는 손(잘하는·보통·서툰)과 박자를 모르는 손

const DT = 1 / 120;

/** 박자를 듣고 뛰는 손의 솜씨 */
export interface Skill {
  /** 때가 흔들리는 폭(표준편차, 초) */
  jitter: number;
  /** 빠르기가 바뀔 때 앞의 박자를 따라가는 몫(0 = 바로 맞춘다) */
  lag: number;
  /** 줄 사이에 한 번 더 누르는 몫 · 멍하니 안 누르는 몫 · 곰이 셀 때 못 참고 누르는 몫 */
  stray: number;
  lapse: number;
  eager: number;
}

/** 박자를 듣고 뛰는 손이 깨는 데 걸린 시간(초)과 걸린 수. 못 깨면 Infinity */
export function playWith(
  seed: number,
  skill: Skill,
  limit = 240,
  watch?: (round: Round, dt: number, events: readonly Happening[]) => void,
): { seconds: number; misses: number } {
  const seed2 = seed + 4096,
    order = seeded(seed),
    round = new Round(order),
    rand = seeded(seed2),
    plans = new Map<number, { at: number; extra: number }>();
  let before = 0;
  round.start();
  for (let clock = 0; clock < limit; clock += DT) {
    const events = round.advance(DT);
    watch?.(round, DT, events);
    if (round.isClear) return { seconds: clock, misses: round.misses };
    const [pass] = round.passes;
    if (!pass || round.down > 0) continue;
    let plan = plans.get(pass.id);
    if (!plan) {
      // 세고 도는 줄은 앞의 박자가 없어 조금 더 흔들린다
      const shake = pass.isCounted ? 1.3 : 1,
        behind = pass.isCounted ? 0 : (before - pass.period) * skill.lag,
        off = bell(rand) * skill.jitter * shake + behind,
        isLapsed = rand() < skill.lapse,
        isEager = pass.isCounted && rand() < skill.eager,
        isStray = rand() < skill.stray,
        early = isEager ? pass.at - pass.period * 1.5 : pass.at - 0.3 - rand() * 0.2,
        extra = isEager || isStray ? early : Infinity;
      plan = { at: isLapsed ? Infinity : pass.at - LEAD + off, extra };
      plans.set(pass.id, plan);
      before = pass.period;
    }
    if (round.time >= plan.extra) {
      const shift = pass.at,
        tapped = round.tap();
      watch?.(round, 0, tapped);
      plan.extra = Infinity;
      // 곰이 다시 세면 그만큼 미뤄 뛴다
      plan.at += pass.at - shift;
    }
    if (round.time < plan.at) continue;
    const tapped = round.tap();
    watch?.(round, 0, tapped);
    if (round.isClear) return { seconds: clock, misses: round.misses };
    plan.at = Infinity;
  }
  return { seconds: Infinity, misses: round.misses };
}

/** 박자를 모르는 손: 시작한 뒤 every 초마다 누른다. seconds 초 뒤의 넘은 수를 돌려준다 */
export function playBlind(seed: number, every: number, seconds: number): number {
  const order = seeded(seed),
    round = new Round(order);
  let next = every;
  round.start();
  for (let clock = 0; clock < seconds && !round.isClear; clock += DT) {
    round.advance(DT);
    if (clock < next) continue;
    round.tap();
    next += every;
  }
  return round.count;
}

/* ─── 내부 ─────────────────────────── */

function bell(rand: Rng): number {
  const sum = rand() + rand() + rand() + rand() - 2;
  return sum * 1.73;
}

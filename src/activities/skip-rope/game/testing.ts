import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import type { Happening } from "./rules";
import { LEAD, Round } from "./rules";

// 테스트의 손 모형: 줄을 보고 뛰는 손(잘하는·보통·서툰)과 보지 않는 꼼수 손

const DT = 1 / 120;

/** 보고 뛰는 손의 솜씨 */
export interface Skill {
  /** 때가 흔들리는 폭(표준편차, 초) */
  jitter: number;
  /** 멈칫하는 줄에 속는 몫 · 손짓을 잘못 고르는 몫 · 오래 눌러야 할 때 짧게 떼는 몫 */
  fooled: number;
  wrong: number;
  short: number;
}

/** 보고 뛰는 손이 깨는 데 걸린 시간(초)과 걸린 수. 못 깨면 Infinity */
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
    plan = new Map<number, { at: number; kind: "tap" | "hold" | "duck" }>();
  let waited = 0,
    letGo = -1;
  for (let clock = 0; clock < limit; clock += DT) {
    const events = round.advance(DT);
    watch?.(round, DT, events);
    if (round.isClear) return { seconds: clock, misses: round.misses };
    if (letGo >= 0 && clock >= letGo) {
      round.release();
      letGo = -1;
    }
    const hold = (kind: "tap" | "hold" | "duck") => {
      if (kind === "duck") {
        round.duck();
        return;
      }
      round.press();
      letGo = clock + (kind === "hold" ? 0.4 : 0.08);
    };
    const { waiting } = round;
    if (waiting) {
      waited += DT;
      if (waited < 0.8) continue;
      waited = 0;
      plan.set(waiting.id, { at: Infinity, kind: "tap" });
      const kind = waiting.kind === "high" ? "duck" : waiting.double ? "hold" : "tap";
      hold(kind);
      continue;
    }
    const pass = round.passes.find(
      (one) => one.double !== "second" && plan.get(one.id)?.at !== Infinity,
    );
    if (!pass || round.down > 0) continue;
    let one = plan.get(pass.id);
    if (!one) {
      const right = pass.kind === "high" ? "duck" : pass.double ? "hold" : "tap",
        isWrong = rand() < skill.wrong,
        isShort = right === "hold" && rand() < skill.short,
        isFooled = (pass.shape === "stall" || pass.shape === "snap") && rand() < skill.fooled,
        off = bell(rand) * skill.jitter,
        early = isFooled ? pass.from + 0.95 : pass.at;
      const slipped = right === "tap" ? "hold" : "tap",
        kind = isWrong ? slipped : isShort ? "tap" : right;
      one = { at: early - LEAD + off, kind };
      plan.set(pass.id, one);
    }
    if (round.time < one.at) continue;
    hold(one.kind);
    one.at = Infinity;
  }
  return { seconds: Infinity, misses: round.misses };
}

/** 보지 않는 손: every 초마다 act 를 한다. 가장 멀리 간 수를 돌려준다(깨면 목표 수) */
export function playBlind(
  seed: number,
  every: number,
  act: (round: Round, i: number) => void,
  limit = 150,
): number {
  const order = seeded(seed),
    round = new Round(order);
  let next = 0.5,
    count = 0,
    best = 0;
  for (let clock = 0; clock < limit && !round.isClear; clock += DT) {
    round.advance(DT);
    best = Math.max(best, round.count);
    if (clock < next) continue;
    act(round, count);
    count += 1;
    next += every;
  }
  return best;
}

/* ─── 내부 ─────────────────────────── */

function bell(rand: Rng): number {
  const sum = rand() + rand() + rand() + rand() - 2;
  return sum * 1.73;
}

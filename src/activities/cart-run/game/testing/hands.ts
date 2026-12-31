import { seeded } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

import type { Lane } from "../course";
import { gateOf } from "../course";
import { bestOf, Run } from "../rules";

// 테스트가 쓰는 손: 다음 모서리를 보고, 겨눈 때에서 조금씩 빗나가게 누른다

/** 손의 솜씨 */
export interface Hand {
  /** 누르는 때가 흔들리는 정도(초) */
  shake: number;
  /** 한눈파는 비율과 그때 늦는 시간(초) */
  lapse: number;
  late: number;
  /** 겨누는 자리: 0 = 가장 붙어서, 0.5 = 한가운데 */
  aim: number;
  /** 1+1 로 가는 비율 */
  greed: number;
}

/** 잘하는 손 */
export const GOOD: Hand = { shake: 0.03, lapse: 0.005, late: 0.15, aim: 0.27, greed: 0.8 };
/** 보통 손 */
export const NORMAL: Hand = { shake: 0.07, lapse: 0.05, late: 0.2, aim: 0.45, greed: 0.4 };
/** 서툰 손 */
export const POOR: Hand = { shake: 0.1, lapse: 0.09, late: 0.25, aim: 0.5, greed: 0.2 };

const DT = 1 / 60;

/** 한 판을 끝까지 논다 */
export function play(
  seed: number,
  hand: Hand,
  limit = 300,
  look: (run: Run, dt: number) => void = () => {},
) {
  const run = new Run(seeded(seed)),
    rand = seeded(seed + 4242);
  let planned: Lane | null = null,
    aim = 0,
    skips = false,
    waited = 0,
    seconds = 0;
  run.tap();
  while (!run.isClear && seconds < limit) {
    run.advance(DT);
    look(run, DT);
    seconds += DT;
    if (run.crashed >= 0) {
      planned = null;
      continue;
    }
    if (run.isWaiting) {
      waited += DT;
      if (waited > 0.35) run.tap();
      continue;
    }
    waited = 0;
    const { lane } = run;
    if (planned !== lane) {
      planned = lane;
      skips = lane.straight !== null && (!lane.turn || rand() < hand.greed);
      const gate = gateOf(lane) ?? { from: 0, to: 0 },
        error = normal(rand) * hand.shake + (rand() < hand.lapse ? hand.late : 0),
        // 간식이 한쪽 줄에만 있으면 밝은 띠를 겨눈다
        best = lane.turn?.line ? bestOf(lane) : null,
        wanted = best ? (best.from + best.to) / 2 : gate.from + (gate.to - gate.from) * hand.aim;
      aim = wanted + error * run.speed;
    }
    if (!skips && run.heading === lane.dir && run.aim >= aim) run.tap();
  }
  return { seconds: run.isClear ? seconds : Infinity, crashes: run.crashes, lanes: run.lane.id };
}

/** 보지 않는 손: next 가 준 초마다 누른다 */
export function blind(seed: number, next: () => number, limit = 300): number {
  const run = new Run(seeded(seed));
  let wait = next();
  run.tap();
  for (let clock = 0; clock < limit; clock += DT) {
    run.advance(DT);
    wait -= DT;
    if (wait <= 0) {
      run.tap();
      wait = next();
    }
    if (run.isClear) return clock;
  }
  return Infinity;
}

/* ─── 내부 ─────────────────────────── */

function normal(rand: Rng): number {
  const spread = Math.sqrt(-2 * Math.log(1 - rand()));
  return spread * Math.cos(2 * Math.PI * rand());
}

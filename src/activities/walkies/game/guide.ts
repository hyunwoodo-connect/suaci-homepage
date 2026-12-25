import { HOP_HEIGHTS } from "./effects";
import type { Run } from "./run";

// 강아지는 알아서 다 넘는다: 제 줄 앞의 것을 보고 뛸지 몸을 낮출지 정한다. 판정에는 끼지 않는다 — 넘어지는 것은 사람뿐이다

/** 강아지가 할 것: 뛰는 높이(m, 0 이면 안 뛴다)와 몸 낮추기 */
export interface DogPlan {
  hop: number;
  isLow: boolean;
}

/** 이보다 먼 것은 아직 보지 않는다(m) */
const SIGHT = 5;
/** 현수막 앞뒤로 몸을 낮추는 거리(m) */
const LOW_FROM = 2,
  LOW_UNTIL = -0.9;
/** 뛰어 가장 높은 데까지 걸리는 시간을 셈하는 값(m/초², 중력의 절반) */
const HALF_GRAVITY = 15;

/** dogS 에 있는 강아지가 이번에 할 것 */
export function planDog(run: Run, dogS: number): DogPlan {
  const plan: DogPlan = { hop: 0, isLow: false };
  for (const thing of run.things) {
    const ahead = thing.s - dogS;
    if (ahead > SIGHT) break;
    if (thing.lane !== run.lane || ahead < LOW_UNTIL) continue;
    if (thing.kind === "gate" && ahead < LOW_FROM) plan.isLow = true;
    const height = HOP_HEIGHTS[thing.kind];
    if (!height || run.turbo > 0 || ahead < 0) continue;
    const fall = height / HALF_GRAVITY,
      riseSeconds = Math.sqrt(fall);
    if (ahead < run.speed * riseSeconds) plan.hop = height;
  }
  return plan;
}

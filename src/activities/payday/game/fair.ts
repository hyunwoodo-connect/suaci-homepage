import type { Course } from "./course";
import type { Kind } from "./rules";
import { HAZARD_LANE, KINDS } from "./rules";

// 공정함의 셈: 피할 것을 놓아도 되는 자리인가. 길(받을 것을 따라가는 사람이 있을 자리)에서 넉넉히 떨어져 있고,
// 길의 양쪽을 한꺼번에 막지 않고, 덤을 다녀오는 틈에는 아무것도 떨어지지 않아야 한다

/** 피할 것끼리 닿는 때가 이 안(초)이면 같이 온 것으로 친다 */
const NEAR_SECONDS = 0.6;
/** 구독료는 같은 자리에 이 간격(초)으로 세 번 온다 */
export const SUB_EVERY = 0.6,
  SUB_TIMES = 3;
/** 피할 것이 저금통 높이에 걸려 있는 시간(초)보다 넉넉하게 */
const LINGER = 0.15;
/** 덤이 떨어지는 때의 앞뒤로 이만큼(초)은 다른 피할 것이 떨어지지 않는다 */
const BAIT_CALM = 0.75;

/** 그 시각에 길이 지나는 가로 자리(m) */
export function pathAt(course: Course, at: number): number {
  const { trail } = course;
  let before = trail[0];
  for (const step of trail) {
    if (step.at >= at) {
      const span = step.at - before.at;
      if (span <= 0) return step.x;
      const ratio = (at - before.at) / span,
        held = Math.max(0, ratio);
      return before.x + (step.x - before.x) * held;
    }
    before = step;
  }
  return before.x;
}

// 덤을 다녀오는 동안에는 다른 피할 것이 떨어지지 않는다 — 길을 벗어나 있는 사람이 맞으면 억울하다
function isCalm(course: Course, at: number): boolean {
  const apart = at - course.lastBait;
  return course.lastBait > 0 && Math.abs(apart) < BAIT_CALM;
}

/** 덤을 놓을 때 앞뒤로 이미 놓인 피할 것이 없나 */
export function isBaitClear(course: Course, at: number): boolean {
  return course.drops.every(
    (drop) => !KINDS[drop.kind].isBad || Math.abs(drop.at - at) >= BAIT_CALM,
  );
}

/** 길을 따라가는 사람이 맞지 않는 자리인가. 두 개가 길의 양쪽을 한꺼번에 막지도 않는다 */
export function isFair(course: Course, kind: Kind, at: number, x: number, safe: number): boolean {
  if (Math.abs(x) > HAZARD_LANE) return false;
  const times = kind === "sub" ? SUB_TIMES : 1;
  for (let i = 0; i < times; i += 1) {
    const when = at + i * SUB_EVERY;
    if (isCalm(course, when)) return false;
    if (!isClearOfPath(course, when, x, safe)) return false;
    if (!isClearOfHazards(course, when, x)) return false;
  }
  return true;
}

/** 그때 그 자리가 길(과 다음 동전으로 가는 길목)에서 safe 만큼 떨어져 있나 */
export function isClearOfPath(course: Course, at: number, x: number, safe: number): boolean {
  // 앞의 것을 받고 다음 것으로 가는 사람은 그 둘 사이 어디에나 있을 수 있다(미리 가서 기다리기도 한다).
  // 피할 것은 저금통 옆구리에 잠깐 걸려 있으므로 그 사이에 떠나는 길까지 본다
  let low = Infinity,
    high = -Infinity,
    before = course.trail[0];
  for (const step of course.trail) {
    if (step.at <= at) {
      before = step;
      continue;
    }
    low = Math.min(low, step.x);
    high = Math.max(high, step.x);
    if (step.at > at + LINGER) break;
  }
  low = Math.min(low, before.x);
  high = Math.max(high, before.x);
  return x <= low - safe || x >= high + safe;
}

function isClearOfHazards(course: Course, at: number, x: number): boolean {
  const path = pathAt(course, at);
  for (const drop of course.drops) {
    const apart = drop.at - at;
    if (!KINDS[drop.kind].isBad || Math.abs(apart) > NEAR_SECONDS) continue;
    const isSameSide = (drop.x - path) * (x - path) > 0;
    if (!isSameSide) return false;
  }
  return true;
}

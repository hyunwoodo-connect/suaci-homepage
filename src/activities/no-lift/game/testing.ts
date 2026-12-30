import type { Climb } from "./rules";
import { floorOf, HALF, stepX } from "./rules";

// 시험용 자동 손: 규칙만으로 한 판을 논다

/** 이번 틱에 가려는 x */
export type Hand = (climb: Climb, rng: () => number) => number;

/** 다음에 밟으려는 것: 지금 뛰는 높이로 닿는 것 가운데 가장 높은 것(없으면 가장 가까운 아래 것) */
export function targetOf(climb: Climb): number {
  const top = climb.vy > 0 ? climb.y + (climb.vy * climb.vy) / 22 : climb.y;
  for (let i = climb.steps.length - 1; i >= 0; i -= 1)
    if (climb.steps[i].y < top - 0.12 && climb.isThere(i)) return i;
  return 0;
}

/** 잘하는 손(blur 0.1) · 서툰 손(blur 0.4): 겨누되 blur(m)만큼 빗나가고 lag 초 늦게 본다 */
export function aimer(blur: number, lag: number): Hand {
  let seen = -1,
    since = 0,
    off = 0,
    held = 0;
  return (climb, rng) => {
    const target = targetOf(climb);
    if (target !== seen) {
      seen = target;
      since = climb.time;
      off = (rng() + rng() - 1) * blur * 2;
    }
    if (climb.time - since >= lag) held = stepX(climb.steps[target], climb.time) + off;
    return held;
  };
}

/** 한 판을 끝까지(또는 limit 초까지) 논다 */
export function play(climb: Climb, hand: Hand, rng: () => number, limit = 400): number {
  while (!climb.isHome && climb.time < limit) {
    const aim = hand(climb, rng);
    const tick = 1 / 60;
    climb.advance(tick, aim);
  }
  return climb.time;
}

/** floor 층까지는 잘하는 손으로 오르고, 거기서부터 cheat 로 limit 초 논다. null 은 손을 뗀 것(바람에 흘러간다) */
export function leaveAt(
  climb: Climb,
  floor: number,
  cheat: Hand | null,
  rng: () => number,
  limit: number,
) {
  const skilled = aimer(0.08, 0.05),
    tick = 1 / 60;
  let aim = 0,
    since = -1;
  while (!climb.isHome) {
    if (since < 0 && floorOf(climb.y) >= floor) since = climb.time;
    if (since >= 0 && climb.time - since > limit) return;
    const hand = since < 0 ? skilled : cheat;
    if (hand) aim = hand(climb, rng);
    else {
      const drifted = aim + climb.wind * tick,
        capped = Math.min(HALF, drifted);
      aim = Math.max(-HALF, capped);
    }
    climb.advance(tick, aim);
  }
}

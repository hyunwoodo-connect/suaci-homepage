import type { GameGoal } from "../game";

/** '불멍 준비'의 목표: 팬 장작의 수(판정의 GOAL 과 같다 — round.test 가 지킨다) */
export const CHOP_CHOP_GOAL: GameGoal = {
  picture: "/events/chop-chop/wood.webp",
  name: "장작",
  count: 60,
};

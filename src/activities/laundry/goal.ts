import type { GameGoal } from "../game";

/** '빨래 끝'의 목표: 옷장에 넣은 빨래 탑(수는 rules 의 TRIPS — rules.test 가 지킨다) */
export const LAUNDRY_GOAL: GameGoal = {
  picture: "/events/laundry/basket.svg",
  name: "빨래 탑",
  count: 5,
};

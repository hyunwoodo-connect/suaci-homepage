import type { GameGoal } from "../game";

/** '연차 냈어요'의 목표: 종이비행기로 날며 모으는 여행 도장 */
export const DAY_OFF_GOAL: GameGoal = {
  picture: "/events/day-off/stamp.webp",
  name: { ko: "여행 도장", en: "Travel stamps", ja: "旅行スタンプ" },
  count: 140,
};

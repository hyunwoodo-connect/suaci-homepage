import type { GameGoal } from "../game";

/** '구겨서 던져'의 목표: 휴지통에 넣은 보고서(수는 자리의 수 — round.test 가 지킨다) */
export const TOSS_IT_GOAL: GameGoal = {
  picture: "/events/toss-it/ball.webp",
  name: { ko: "골인한 보고서", en: "Reports binned", ja: "入れた報告書" },
  count: 12,
};

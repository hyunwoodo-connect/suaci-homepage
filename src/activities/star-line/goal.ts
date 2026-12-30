import type { GameGoal } from "@/activities/game";

/** '별 보러 갈래'의 목표: 별을 이어 하늘에 띄운 별자리(수는 틀의 수 — round.test 가 지킨다) */
export const STAR_LINE_GOAL: GameGoal = {
  picture: "/events/star-line/goal.webp",
  name: { ko: "별자리", en: "Constellations", ja: "星座" },
  count: 8,
};

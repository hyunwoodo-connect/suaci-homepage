import type { GameGoal } from "@/activities/game";

/** '별 보러 갈래'의 목표: 손을 떼지 않고 한 번에 그린 별자리(수는 틀의 수 — round.test 가 지킨다) */
export const STAR_LINE_GOAL: GameGoal = {
  // 그림은 에셋 단계에서 바꾼다 — 지금은 랜덤박스 그림을 빌려 쓴다
  picture: "/events/box/box.webp",
  name: "별자리",
  count: 8,
};

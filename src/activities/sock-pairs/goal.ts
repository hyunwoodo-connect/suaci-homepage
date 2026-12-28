import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/kinds";

/** '양말 한 짝 어디 갔어'의 목표: 서랍에 넣을 양말 짝의 수(수는 무늬의 수 — round.test 가 지킨다) */
export const SOCK_PAIRS_GOAL: GameGoal = {
  // 그림은 에셋 단계에서 바꾼다 — 그때까지 랜덤박스 그림을 빌려 쓴다
  picture: "/events/box/box.webp",
  name: "짝 맞춘 양말",
  count: GOAL,
};

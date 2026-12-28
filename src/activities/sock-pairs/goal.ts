import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/kinds";

/** '양말 한 짝 어디 갔어'의 목표: 서랍에 넣을 양말 짝의 수(수는 무늬의 수 — round.test 가 지킨다) */
export const SOCK_PAIRS_GOAL: GameGoal = {
  // 도형 단계의 그림(직접 그린 양말 한 켤레) — 에셋 단계에서 바꾼다
  picture: "/events/sock-pairs/pair.svg",
  // 틀이 뒤에 '17개'를 붙인다 — 낱개가 아니라 켤레로 읽히게
  name: "양말 켤레",
  count: GOAL,
};

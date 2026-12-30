import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/kinds";

/** '양말 한 짝 어디 갔어'의 목표: 서랍에 넣을 양말 짝의 수 */
export const SOCK_PAIRS_GOAL: GameGoal = {
  // 직접 그린 양말 한 켤레
  picture: "/events/sock-pairs/pair.svg",
  // 틀이 뒤에 '12개'를 붙인다 — 낱개가 아니라 켤레로 읽히게
  name: { ko: "짝 맞춘 양말", en: "Sock pairs", ja: "くつ下のペア" },
  count: GOAL,
};

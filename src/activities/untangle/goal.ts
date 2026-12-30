import type { GameGoal } from "@/activities/game";

/** '꼬인 하루'의 목표: 꼬인 줄 일곱을 풀고 마지막에 이어폰을 감는다 — 푼 줄 여덟(수는 round.test 가 지킨다) */
export const UNTANGLE_GOAL: GameGoal = {
  picture: "/events/untangle/coil.webp",
  name: { ko: "푼 줄", en: "Cords untangled", ja: "ほどいたコード" },
  count: 8,
};

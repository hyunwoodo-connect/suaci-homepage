import type { GameGoal } from "@/activities/game";

import { DAYS } from "./game/rules";

/** '차 좀 뺄게요'의 목표: 월요일부터 금요일까지 하루에 한 번씩 여는 주차장 차단기(수는 날의 수) */
export const FIRST_OUT_GOAL: GameGoal = {
  // 도형으로 그린 차단기 — 에셋 단계에서 그림으로 바꾼다
  picture: "/events/first-out/gate.svg",
  name: "주차장 차단기",
  count: DAYS.length,
};

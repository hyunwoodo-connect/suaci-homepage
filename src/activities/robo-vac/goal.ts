import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/rules";

/** '청소는 얘가 해요'의 목표: 로봇청소기가 먹을 먼지(수는 판정의 GOAL 그대로) */
export const ROBO_VAC_GOAL: GameGoal = {
  // 그림은 우선 랜덤박스 그림을 빌려 쓴다 — 에셋 단계에서 먼지 그림으로 바꾼다
  picture: "/events/box/box.webp",
  name: "먼지",
  count: GOAL,
};

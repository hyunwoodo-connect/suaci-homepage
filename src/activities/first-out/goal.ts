import type { GameGoal } from "@/activities/game";

import { FLOORS } from "./game/rules";

/** '차 좀 뺄게요'의 목표: 지하 3층부터 한 층에 하나씩 여는 주차장 차단기(수는 층의 수) */
export const FIRST_OUT_GOAL: GameGoal = {
  // 그림은 우선 랜덤박스 그림을 빌려 쓴다 — 에셋 단계에서 차단기 그림으로 바꾼다
  picture: "/events/box/box.webp",
  name: "주차장 차단기",
  count: FLOORS.length,
};

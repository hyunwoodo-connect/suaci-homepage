import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/rules";

/** '청소는 얘가 해요'의 목표: 로봇청소기가 먹을 먼지(수는 판정의 GOAL 그대로) */
export const ROBO_VAC_GOAL: GameGoal = {
  // 눈 달린 먼지 뭉치 — 판 위의 먼지와 같은 모양이다
  picture: "/events/robo-vac/dust.svg",
  name: { ko: "먼지", en: "Dust", ja: "ほこり" },
  count: GOAL,
};

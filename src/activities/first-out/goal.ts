import type { GameGoal } from "@/activities/game";

import { DAYS } from "./game/rules";

/** '차 좀 뺄게요'의 목표: 월요일부터 금요일까지 통로를 막은 차를 밀어 빈 칸에 세우고 하루에 한 번씩 빼내는 내 차(수는 날의 수) */
export const FIRST_OUT_GOAL: GameGoal = {
  // 게임 화면에서 오린 내 차(눈 달린 라임색 장난감 차)
  picture: "/events/first-out/car.webp",
  name: { ko: "내 차 빼기", en: "Cars out", ja: "出せた車" },
  count: DAYS.length,
};

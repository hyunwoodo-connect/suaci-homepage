import type { GameModule } from "@/activities/game";

import { TO_DO_GOAL } from "./goal";

/** 할 일 다 부숴 — 벽에 붙은 포스트잇을 쿠션으로 받아친 공으로 모두 뗀다(벽돌깨기). 떼는 동안에도 자꾸 더 붙는다 */
export const TO_DO: GameModule = {
  id: "to-do",
  thumbnail: "/events/to-do/thumb.webp",
  goal: TO_DO_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

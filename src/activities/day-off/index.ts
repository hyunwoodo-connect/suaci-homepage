import type { GameModule } from "@/activities/game";

import { DAY_OFF_GOAL } from "./goal";

/** 연차 냈어요 — 연차 신청서로 접은 종이비행기에 타고, 꾹 누르고 떼어 물결을 그리며 여행 도장 140개를 모으면 깬다 */
export const DAY_OFF: GameModule = {
  id: "day-off",
  thumbnail: "/events/day-off/thumb.webp",
  goal: DAY_OFF_GOAL,
  async load() {
    return import("./game");
  },
};

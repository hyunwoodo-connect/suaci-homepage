import type { GameModule } from "@/activities/game";

import { FLOORS, GOAL_NAME } from "./goal";

/** 엘리베이터 고장 — 이불과 실외기를 밟고 튀어 올라 60층 우리 집 침대에 눕는다 */
export const NO_LIFT: GameModule = {
  id: "no-lift",
  thumbnail: "/events/no-lift/cover.webp",
  goal: { picture: "/events/no-lift/lift.svg", name: GOAL_NAME, count: FLOORS },
  async load() {
    return import("./game");
  },
};

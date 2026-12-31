import type { GameModule } from "@/activities/game";

import { GOAL_NAME, TRAINS } from "./goal";

/** 저 내려요 — 만원 열차에서 말랑한 승객들을 헤치고, 문이 닫히기 전에 내린다 */
export const NEXT_STOP: GameModule = {
  id: "next-stop",
  thumbnail: "/events/next-stop/cover.webp",
  goal: { picture: "/events/next-stop/goal.svg", name: GOAL_NAME, count: TRAINS },
  async load() {
    return import("./game");
  },
};

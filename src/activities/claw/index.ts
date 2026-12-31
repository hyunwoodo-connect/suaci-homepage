import type { GameModule } from "@/activities/game";

import { GOAL_NAME, TARGET } from "./goal";

/** 인형 뽑기 — 집게 대신 줄에 매달려 인형 더미로 풍덩, 품에 붙여 와 배출구에 떨어뜨린다 */
export const CLAW: GameModule = {
  id: "claw",
  thumbnail: "/events/claw/cover.webp",
  goal: { picture: "/events/claw/goal.svg", name: GOAL_NAME, count: TARGET },
  async load() {
    return import("./game");
  },
};

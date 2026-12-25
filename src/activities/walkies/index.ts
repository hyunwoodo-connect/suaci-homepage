import type { GameModule } from "@/activities/game";

import { WALKIES_GOAL } from "./goal";

/** 산책 갈 사람? — 목줄을 문 강아지에게 끌려가며 줄을 바꾸고 뛰고 숙인다. 테니스공 20개를 주우면 깬다 */
export const WALKIES: GameModule = {
  id: "walkies",
  thumbnail: "/events/walkies/thumb.webp",
  goal: WALKIES_GOAL,
  async load() {
    return import("./game");
  },
};

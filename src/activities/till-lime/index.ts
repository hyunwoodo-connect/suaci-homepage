import type { GameModule } from "@/activities/game";

import { TILL_LIME_GOAL } from "./goal";

/** 라임이 될 때까지 — 상자에 과일을 떨어뜨려 같은 것끼리 합친다. 마지막 과일인 라임을 두 개 만들면 깬다 */
export const TILL_LIME: GameModule = {
  id: "till-lime",
  thumbnail: "/events/till-lime/thumb.webp",
  goal: TILL_LIME_GOAL,
  async load() {
    return import("./game");
  },
};

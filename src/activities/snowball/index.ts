import type { GameModule } from "@/activities/game";

import { GOAL_NAME, SNOWMEN } from "./goal";

/** 눈 온 김에 — 눈덩이 위에 올라타 동네를 굴러 눈사람 셋을 세우고 눈밭에 눕는다 */
export const SNOWBALL: GameModule = {
  id: "snowball",
  thumbnail: "/events/snowball/cover.webp",
  goal: { picture: "/events/snowball/goal.svg", name: GOAL_NAME, count: SNOWMEN },
  async load() {
    return import("./game");
  },
};

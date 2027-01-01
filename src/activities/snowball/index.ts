import type { GameModule } from "@/activities/game";

import { GOAL_NAME, SNOWMEN } from "./goal";

/** 눈 온 김에 — 눈덩이 위에 올라타 흰 눈 위를 굴려 테에 딱 맞게 키우고, 자리에 밀어 넣어 눈사람 셋을 쌓는다 */
export const SNOWBALL: GameModule = {
  id: "snowball",
  thumbnail: "/events/snowball/cover.webp",
  goal: { picture: "/events/snowball/goal.svg", name: GOAL_NAME, count: SNOWMEN },
  async load() {
    return import("./game");
  },
};

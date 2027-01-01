import type { GameModule } from "@/activities/game";

import { GOAL_NAME, TARGET } from "./goal";

/** 퇴근하고 풍덩 — 옥상 수영장의 고래가 쏘아 올리면, 누르는 동안 공중에서 돌고 떼면 몸을 펴 똑바로 물에 들어간다 */
export const BIG_SPLASH: GameModule = {
  id: "big-splash",
  thumbnail: "/events/big-splash/cover.webp",
  goal: { picture: "/events/big-splash/goal.svg", name: GOAL_NAME, count: TARGET },
  async load() {
    return import("./game");
  },
};

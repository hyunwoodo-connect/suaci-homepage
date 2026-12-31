import type { GameModule } from "@/activities/game";

import { GOAL_NAME, HEARTS } from "./goal";

/** 금요일 노래방 — 박자에 맞춰 쓱 밀어 춤추고 소파에 벌렁 눕는다 */
export const KARAOKE: GameModule = {
  id: "karaoke",
  thumbnail: "/events/karaoke/cover.webp",
  goal: { picture: "/events/karaoke/goal.svg", name: GOAL_NAME, count: HEARTS },
  async load() {
    return import("./game");
  },
};

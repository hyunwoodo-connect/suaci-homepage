import type { GameModule } from "@/activities/game";

import { GOAL_NAME, TURNS } from "./goal";

/** 오늘부터 운동 — 처진 훌라후프를 돌던 쪽으로 쓸어 살리며, 욕심껏 여러 개 걸어 백 바퀴를 채우고 눕는다 */
export const HOOP: GameModule = {
  id: "hoop",
  thumbnail: "/events/hoop/cover.webp",
  goal: { picture: "/events/hoop/goal.svg", name: GOAL_NAME, count: TURNS },
  async load() {
    return import("./game");
  },
};

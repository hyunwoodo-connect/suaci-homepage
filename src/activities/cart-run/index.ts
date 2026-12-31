import type { GameModule } from "@/activities/game";

import { GOAL_NAME, SNACKS } from "./goal";

/** 카트 타고 한 바퀴 — 멈추지 않는 카트를 톡 눌러 꺾으며 간식을 담고 밤 주차장으로 미끄러져 나간다 */
export const CART_RUN: GameModule = {
  id: "cart-run",
  thumbnail: "/events/cart-run/cover.webp",
  goal: { picture: "/events/cart-run/goal.svg", name: GOAL_NAME, count: SNACKS },
  async load() {
    return import("./game");
  },
};

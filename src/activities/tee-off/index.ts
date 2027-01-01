import type { GameModule } from "@/activities/game";

import { GOAL_NAME, TARGET } from "./goal";

/** 오늘은 내가 공 — 투명한 골프공 안에 들어가 뒤로 당겼다 놓아 굴러간다. 벽에 튕기는 각도를 재어 아홉 홀에 쏙 들어간다 */
export const TEE_OFF: GameModule = {
  id: "tee-off",
  thumbnail: "/events/tee-off/cover.webp",
  goal: { picture: "/events/tee-off/goal.svg", name: GOAL_NAME, count: TARGET },
  async load() {
    return import("./game");
  },
};

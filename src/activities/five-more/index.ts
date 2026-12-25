import type { GameModule } from "@/activities/game";

import { FIVE_MORE_GOAL } from "./goal";

/** 5분만 더 — 침대 곳곳에서 솟는 알람을 톡 눌러 끈다. 잠이 다 깨기 전에 서른 개를 끄면 깬다 */
export const FIVE_MORE: GameModule = {
  id: "five-more",
  thumbnail: "/events/five-more/thumb.webp",
  goal: FIVE_MORE_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

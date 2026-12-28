import type { GameModule } from "@/activities/game";

import { STAR_LINE_GOAL } from "./goal";

/** 별 보러 갈래 — 잠 안 오는 밤 옥상에서, 손을 떼지 않고 별을 한 번에 이어 별자리 여덟을 그리면 돗자리에 눕는다 */
export const STAR_LINE: GameModule = {
  id: "star-line",
  goal: STAR_LINE_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

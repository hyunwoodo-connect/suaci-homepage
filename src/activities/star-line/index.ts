import type { GameModule } from "@/activities/game";

import { STAR_LINE_GOAL } from "./goal";

/** 별 보러 갈래 — 퇴근한 밤 옥상 돗자리에서, 숨 쉬는 별을 손 떼지 않고 이어 별자리 여덟을 하늘에 띄우면 그 아래 눕는다 */
export const STAR_LINE: GameModule = {
  id: "star-line",
  thumbnail: "/events/star-line/cover.webp",
  goal: STAR_LINE_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

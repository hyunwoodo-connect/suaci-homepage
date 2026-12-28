import type { GameModule } from "@/activities/game";

import { FIRST_OUT_GOAL } from "./goal";

/** 차 좀 뺄게요 — 퇴근길 지하 주차장에서 아바타가 이중주차한 차들을 밀어 내 차를 뺀다. 월요일부터 금요일까지 닷새를 빠져나오면 깬다 */
export const FIRST_OUT: GameModule = {
  id: "first-out",
  thumbnail: "/events/first-out/thumb.webp",
  goal: FIRST_OUT_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

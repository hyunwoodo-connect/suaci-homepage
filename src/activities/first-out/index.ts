import type { GameModule } from "@/activities/game";

import { FIRST_OUT_GOAL } from "./goal";

/** 차 좀 뺄게요 — 퇴근길 지하 주차장에서 이중주차한 차들을 밀어 내 차를 뺀다(칸 밀기). 지하 3층부터 세 층을 빠져나오면 깬다 */
export const FIRST_OUT: GameModule = {
  id: "first-out",
  goal: FIRST_OUT_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

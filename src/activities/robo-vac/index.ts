import type { GameModule } from "@/activities/game";

import { ROBO_VAC_GOAL } from "./goal";

/** 청소는 얘가 해요 — 혼자 가는 로봇청소기를 쓱 밀어 방향만 꺾어 가며 먼지 50개를 먹이면, 충전대로 돌아가 눕는다 */
export const ROBO_VAC: GameModule = {
  id: "robo-vac",
  // 목록의 그림(정사각)은 에셋 단계에서 넣는다: public/events/robo-vac/thumb.webp
  goal: ROBO_VAC_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

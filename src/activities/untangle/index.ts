import type { GameModule } from "@/activities/game";

import { UNTANGLE_GOAL } from "./goal";

/** 꼬인 하루 — 구슬을 끌어 줄이 겹치지 않게 푼다(매듭 풀기). 이어폰·충전 케이블·전구 줄·털실 일곱을 풀고 이어폰을 감으면 깬다 */
export const UNTANGLE: GameModule = {
  id: "untangle",
  thumbnail: "/events/untangle/thumb.webp",
  goal: UNTANGLE_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

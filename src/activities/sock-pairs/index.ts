import type { GameModule } from "@/activities/game";

import { SOCK_PAIRS_GOAL } from "./goal";

/** 양말 한 짝 어디 갔어 — 방바닥에 흩어진 양말에서 같은 무늬 두 짝을 차례로 눌러 열두 켤레를 서랍에 넣는다 */
export const SOCK_PAIRS: GameModule = {
  id: "sock-pairs",
  goal: SOCK_PAIRS_GOAL,
  thumbnail: "/events/sock-pairs/cover.webp",
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

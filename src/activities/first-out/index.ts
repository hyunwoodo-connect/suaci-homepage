import type { GameModule } from "@/activities/game";

import { FIRST_OUT_GOAL } from "./goal";

/** 차 좀 뺄게요 — 퇴근길 주차장에서 아바타가 통로를 막은 차를 한 대씩 어깨로 밀어 빈 칸에 세운다(손가락을 대고 오른쪽으로 끄는 만큼 같이 밀고, 떼면 그 빠르기로 굴러간다). 월요일부터 금요일까지 닷새를 빠져나오면 깬다 */
export const FIRST_OUT: GameModule = {
  id: "first-out",
  thumbnail: "/events/first-out/thumb.webp",
  goal: FIRST_OUT_GOAL,
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

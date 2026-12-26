import type { GameModule } from "../game";
import { TOSS_IT_GOAL } from "./goal";

/** 구겨서 던져 — 반려된 보고서를 구겨 휙 밀어 던진다. 바람·로봇청소기·고양이를 넘어 휴지통에 열두 장을 넣으면 깬다 */
export const TOSS_IT: GameModule = {
  id: "toss-it",
  thumbnail: "/events/toss-it/thumb.webp",
  goal: TOSS_IT_GOAL,
  async load() {
    return import("./game");
  },
};

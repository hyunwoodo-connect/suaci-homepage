import type { GameModule } from "@/activities/game";

import { GOAL_NAME, SKIPS } from "./goal";

/** 점심시간 줄넘기 — 박자 게임: 곰과 토끼가 돌리는 긴 줄이 바닥을 칠 때 톡 눌러 쉰 번 넘고 돗자리에 벌렁 눕는다. 빠르기만 바뀐다 */
export const SKIP_ROPE: GameModule = {
  id: "skip-rope",
  thumbnail: "/events/skip-rope/cover.webp",
  goal: { picture: "/events/skip-rope/goal.svg", name: GOAL_NAME, count: SKIPS },
  async load() {
    return import("./game");
  },
};

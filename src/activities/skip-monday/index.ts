import type { GameModule } from "@/activities/game";

import { SKIP_MONDAY_GOAL } from "./goal";

/** 월요일 건너뛰기 — 꾹 눌러 힘을 모으고 떼면 뛴다. 거대한 달력의 날짜 칸을 건너 주말에 네 번 닿으면 깬다 */
export const SKIP_MONDAY: GameModule = {
  id: "skip-monday",
  thumbnail: "/events/skip-monday/thumb.webp",
  goal: SKIP_MONDAY_GOAL,
  async load() {
    return import("./game");
  },
};

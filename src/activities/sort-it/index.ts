import type { GameModule } from "@/activities/game";

import { SORT_IT_GOAL } from "./goal";

/** 버릴 건 버려 — 밀린 분리수거 날. 손앞에 온 것을 맞는 통 쪽으로 휙 밀어 베란다를 비운다 */
export const SORT_IT: GameModule = {
  id: "sort-it",
  thumbnail: "/events/sort-it/thumb.webp",
  goal: SORT_IT_GOAL,
  async load() {
    return import("./game");
  },
};

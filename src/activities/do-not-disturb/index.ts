import type { GameModule } from "@/activities/game";

import { DO_NOT_DISTURB_GOAL } from "./goal";

/** 방해 금지 — 퇴근했는데 폰에서 알림이 끝도 없이 튀어 오른다. 쓱 그어 120개를 끄면 깬다(치킨·택배는 긋지 않는다) */
export const DO_NOT_DISTURB: GameModule = {
  id: "do-not-disturb",
  thumbnail: "/events/do-not-disturb/thumb.webp",
  goal: DO_NOT_DISTURB_GOAL,
  async load() {
    return import("./game");
  },
};

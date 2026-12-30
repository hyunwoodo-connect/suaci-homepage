import type { GameModule } from "@/activities/game";

import { FULL_FACE_GOAL } from "./goal";

/** 풀메 하고 갈게요 — 민낯으로 온 손님에게 화장품 일곱 가지를 발라 주고 사진을 찍으면 깬다 */
export const FULL_FACE: GameModule = {
  id: "full-face",
  thumbnail: "/events/full-face/cover.webp",
  goal: FULL_FACE_GOAL,
  async load() {
    return import("./game");
  },
};

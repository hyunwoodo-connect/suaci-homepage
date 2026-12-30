import type { GameGoal } from "@/activities/game";

import { GOAL } from "./game/products";

/** 깨는 조건: 화장품 일곱 가지를 바르고 사진을 찍는다 */
export const FULL_FACE_GOAL: GameGoal = {
  picture: "/events/full-face/item/stick.webp",
  name: { ko: "바른 화장품", en: "Makeup applied", ja: "使ったコスメ" },
  count: GOAL,
};

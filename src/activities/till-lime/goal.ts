import type { GameGoal } from "@/activities/game";

/** '라임이 될 때까지'의 목표: 과일을 합치고 합쳐서 끝에 나오는 라임 */
export const TILL_LIME_GOAL: GameGoal = {
  picture: "/events/till-lime/lime.webp",
  name: { ko: "라임", en: "Limes", ja: "ライム" },
  count: 2,
};

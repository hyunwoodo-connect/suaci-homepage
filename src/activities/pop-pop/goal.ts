import type { GameGoal } from "../game";

/** '뽁뽁이'의 목표: 터뜨릴 방울의 수("뽁 333개를 모으면…") */
export const POP_POP_GOAL: GameGoal = {
  picture: "/events/pop-pop/pop.webp",
  name: { ko: "뽁", en: "Pops", ja: "プチプチ" },
  count: 333,
};

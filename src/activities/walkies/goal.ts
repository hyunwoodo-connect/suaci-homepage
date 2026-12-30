import type { GameGoal } from "../game";

/** '산책 갈 사람?'의 목표: 끌려가면서 주운 테니스공 */
export const WALKIES_GOAL: GameGoal = {
  picture: "/events/walkies/ball.webp",
  name: { ko: "테니스공", en: "Tennis balls", ja: "テニスボール" },
  count: 20,
};

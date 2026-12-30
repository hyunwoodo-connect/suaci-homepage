import type { GameGoal } from "../game";

/** '한 스쿱 더'의 목표: 콘 하나에 쌓을 스쿱의 수 */
export const ONE_SCOOP_GOAL: GameGoal = {
  picture: "/events/one-scoop/scoop.webp",
  name: { ko: "스쿱", en: "Scoops", ja: "スクープ" },
  count: 20,
};

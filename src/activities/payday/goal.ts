import type { GameGoal } from "../game";

/** '월급 사수'의 목표: 저금통에 모을 동전의 수 */
export const PAYDAY_GOAL: GameGoal = {
  picture: "/events/payday/coin.webp",
  name: { ko: "동전", en: "Coins", ja: "コイン" },
  count: 120,
};

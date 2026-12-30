import type { GameGoal } from "../game";

/** '5분만 더'의 목표: 꺼야 할 알람. 하나 끌 때마다 5분씩 더 잔다 */
export const FIVE_MORE_GOAL: GameGoal = {
  picture: "/events/five-more/alarm.webp",
  name: { ko: "끈 알람", en: "Alarms off", ja: "止めたアラーム" },
  count: 30,
};

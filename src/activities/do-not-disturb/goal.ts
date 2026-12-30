import type { GameGoal } from "@/activities/game";

/** '방해 금지'의 목표: 쓱 그어 끈 알림 */
export const DO_NOT_DISTURB_GOAL: GameGoal = {
  picture: "/events/do-not-disturb/off.webp",
  name: { ko: "끈 알림", en: "Alerts silenced", ja: "消した通知" },
  count: 120,
};

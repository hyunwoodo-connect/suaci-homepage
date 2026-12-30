import type { GameGoal } from "../game";

/** '퇴근할게요'의 목표: 5층에서 1층까지 한 층에 하나씩 찍는 퇴근 도장(수는 층의 수 — floors.test 가 지킨다) */
export const CLOCK_OUT_GOAL: GameGoal = {
  picture: "/events/clock-out/stamp.webp",
  name: { ko: "퇴근 도장", en: "Clock-out stamps", ja: "退勤スタンプ" },
  count: 5,
};

import type { GameGoal } from "../game";

/** '월요일 건너뛰기'의 목표: 네 주를 건너며 닿는 주말의 수(정해 둔 주의 수 — course.test 가 지킨다) */
export const SKIP_MONDAY_GOAL: GameGoal = {
  picture: "/events/skip-monday/weekend-7.webp",
  name: { ko: "주말", en: "Weekends", ja: "週末" },
  count: 4,
};

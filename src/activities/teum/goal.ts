import type { GameGoal } from "../game";

/** '틈'의 목표: 물풍선 여섯 개를 먹는다(수는 기본 지도에서 먹으면 성공인 수 — goal.test 가 지킨다) */
export const TEUM_GOAL: GameGoal = {
  picture: "/events/teum/balloon.webp",
  name: { ko: "물풍선", en: "Water balloons", ja: "水風船" },
  count: 6,
};

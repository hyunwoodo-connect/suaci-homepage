import type { GameGoal } from "../game";

/** '택배 왔다'의 목표: 테이프를 그어 뜯은 택배 상자(수는 정해 둔 상자의 수 — tapes.test 가 지킨다) */
export const UNBOX_GOAL: GameGoal = {
  // 테이프 붙은 택배 상자(직접 그린 SVG) — 에셋 단계에서 이 게임의 그림으로 바꾼다
  picture: "/events/unbox/box.svg",
  name: "뜯은 택배",
  count: 10,
};

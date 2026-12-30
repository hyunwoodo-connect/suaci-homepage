import type { GameGoal } from "../game";

/** '택배 왔다'의 목표: 테이프를 그어 뜯은 택배 상자(수는 정해 둔 상자의 수 — tapes.test 가 지킨다) */
export const UNBOX_GOAL: GameGoal = {
  picture: "/events/unbox/box.webp",
  name: { ko: "뜯은 택배", en: "Boxes opened", ja: "開けた荷物" },
  count: 10,
};

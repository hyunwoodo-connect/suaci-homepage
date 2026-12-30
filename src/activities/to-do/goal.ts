import type { GameGoal } from "@/activities/game";

/** '할 일 다 부숴'의 목표: 벽에 붙은(그리고 자꾸 더 붙는) 포스트잇을 모두 뗀다 */
export const TO_DO_GOAL: GameGoal = {
  picture: "/events/to-do/note.webp",
  name: { ko: "포스트잇", en: "Sticky notes", ja: "ふせん" },
  count: 72,
};

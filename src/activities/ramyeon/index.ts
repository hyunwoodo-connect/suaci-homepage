import type { GameModule } from "@/activities/game";

/** 라면 물 올렸어 — 누르면 센 불, 떼면 약한 불. 넘치지도 식지도 않게 라면 세 그릇을 끓인다 */
export const RAMYEON: GameModule = {
  id: "ramyeon",
  // 목록의 그림(정사각) — 화면에는 사이트의 두 색으로 찍혀 나온다
  thumbnail: "/events/ramyeon/cover.webp",
  goal: {
    picture: "/events/ramyeon/goal.webp",
    name: { ko: "라면", en: "Ramyeon", ja: "ラーメン" },
    count: 3,
  },
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

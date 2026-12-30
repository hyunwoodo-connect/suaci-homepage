import type { GameModule } from "@/activities/game";

/** __TITLE__ — 한 줄로: 무엇을 하면 깨는 게임인가 */
export const __CONST__: GameModule = {
  id: "__ID__",
  // 목록의 그림(정사각). public/events/__ID__/cover.webp 를 넣고 이 줄을 살린다 — 실제 게임 화면(아바타가 크게 보이는 순간)을 그대로 잘라 쓴다
  // thumbnail: "/events/__ID__/cover.webp",
  // 시작 화면의 목표 한 줄. 그림은 우선 랜덤박스 그림을 빌려 쓴다 — 게임의 그림이 생기면 바꾼다
  goal: { picture: "/events/box/box.webp", name: { ko: "점", en: "Dots", ja: "点" }, count: 5 },
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

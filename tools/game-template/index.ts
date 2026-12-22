import type { GameModule } from "@/activities/game";

/** __TITLE__ — 한 줄로: 무엇을 하면 깨는 게임인가 */
export const __CONST__: GameModule = {
  id: "__ID__",
  // 내 아바타를 데리고 들어가면 true(refresh 화면에 아바타가 선다)
  usesAvatar: false,
  // 목록의 그림(정사각). public/events/__ID__/thumb.webp 를 넣고 이 줄을 살린다 — 화면에는 사이트의 두 색으로 찍혀 나온다
  // thumbnail: "/events/__ID__/thumb.webp",
  // 시작 화면의 목표 한 줄. 그림은 우선 랜덤박스 그림을 빌려 쓴다 — 게임의 그림이 생기면 바꾼다
  goal: { picture: "/events/box/box.webp", name: "점", count: 5 },
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

import type { GameModule } from "@/activities/game";

/** 이불 밖은 위험해 — 이불을 뒤집어쓴 채 집게를 뻗어 방 안의 물건 열두 개를 차례로 끌어온다 */
export const STAY_IN: GameModule = {
  id: "stay-in",
  // 목록의 그림(정사각). public/events/stay-in/thumb.webp 를 넣고 이 줄을 살린다 — 화면에는 사이트의 두 색으로 찍혀 나온다
  // thumbnail: "/events/stay-in/thumb.webp",
  goal: { picture: "/events/box/box.webp", name: "물건", count: 16 },
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

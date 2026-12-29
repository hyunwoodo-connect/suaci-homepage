import type { GameModule } from "@/activities/game";

/** 빨래 끝 — 갠 빨래 탑을 안고, 기우는 반대로 밀어 세우며 옷장까지 다섯 번 나른다 */
export const LAUNDRY: GameModule = {
  id: "laundry",
  // 목록의 그림(정사각). public/events/laundry/thumb.webp 를 넣고 이 줄을 살린다 — 화면에는 사이트의 두 색으로 찍혀 나온다
  // thumbnail: "/events/laundry/thumb.webp",
  goal: { picture: "/events/box/box.webp", name: "빨래 탑", count: 5 },
  async load() {
    // 게임 코드는 여기서 따로 받는다 — 목록 화면의 묶음에 섞이지 않는다
    return import("./game");
  },
};

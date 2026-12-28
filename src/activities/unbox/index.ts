import type { GameModule } from "../game";
import { UNBOX_GOAL } from "./goal";

/** 택배 왔다 — 테이프를 선 따라 쭉 그어 문 앞에 쌓인 상자 열 개를 뜯으면 깬다. 테이프 밖으로 나가면 삐끗 — 마지막으로 돈 모서리까지 다시 붙는다 */
export const UNBOX: GameModule = {
  id: "unbox",
  // 목록의 그림은 에셋 단계에서 넣는다(public/events/unbox/thumb.webp)
  goal: UNBOX_GOAL,
  async load() {
    return import("./game");
  },
};

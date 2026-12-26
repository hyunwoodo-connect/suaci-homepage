import type { GameModule } from "../game";
import { CHOP_CHOP_GOAL } from "./goal";

/** 불멍 준비 — 왼쪽·오른쪽을 톡 눌러 옹이 없는 쪽에서 통나무를 쪼갠다. 장작을 다 모으면 모닥불이 붙는다 */
export const CHOP_CHOP: GameModule = {
  id: "chop-chop",
  thumbnail: "/events/chop-chop/thumb.webp",
  goal: CHOP_CHOP_GOAL,
  async load() {
    return import("./game");
  },
};

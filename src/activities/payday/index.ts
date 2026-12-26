import type { GameModule } from "../game";
import { PAYDAY_GOAL } from "./goal";

/** 월급 사수 — 쏟아지는 동전을 저금통으로 받고 고지서는 피한다. 동전 백 개를 모으면 깬다 */
export const PAYDAY: GameModule = {
  id: "payday",
  thumbnail: "/events/payday/thumb.webp",
  goal: PAYDAY_GOAL,
  async load() {
    return import("./game");
  },
};

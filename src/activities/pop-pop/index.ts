import type { GameModule } from "../game";
import { POP_POP_GOAL } from "./goal";

/** 뽁뽁이 — 택배에서 나온 뽁뽁이를 문질러 터뜨린다. 판을 넘겨 가며 삼백 개를 터뜨리면 깬다 */
export const POP_POP: GameModule = {
  id: "pop-pop",
  thumbnail: "/events/pop-pop/thumb.webp",
  goal: POP_POP_GOAL,
  async load() {
    return import("./game");
  },
};

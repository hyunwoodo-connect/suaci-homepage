import type { GameModule } from "../game";
import { CLOCK_OUT_GOAL } from "./goal";

/** 퇴근할게요 — 누르면 걷고 떼면 상자를 쓴다. 보는 눈을 피해 5층부터 내려가며 층마다 퇴근 도장을 모으면 깬다 */
export const CLOCK_OUT: GameModule = {
  id: "clock-out",
  thumbnail: "/events/clock-out/thumb.webp",
  goal: CLOCK_OUT_GOAL,
  async load() {
    return import("./game");
  },
};

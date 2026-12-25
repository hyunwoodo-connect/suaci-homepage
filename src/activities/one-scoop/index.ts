import type { GameModule } from "../game";
import { ONE_SCOOP_GOAL } from "./goal";

/** 한 스쿱 더 — 흔들리는 스쿠퍼를 톡 눌러 콘 위에 스쿱을 쌓는다. 가게 천장을 뚫고 우주까지 스무 개를 쌓으면 깬다 */
export const ONE_SCOOP: GameModule = {
  id: "one-scoop",
  thumbnail: "/events/one-scoop/thumb.webp",
  goal: ONE_SCOOP_GOAL,
  async load() {
    return import("./game");
  },
};

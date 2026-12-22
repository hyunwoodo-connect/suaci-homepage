import { fetchManifest } from "@/lib/asset-kit/manifest";

import type { GameModule } from "../game";
import { TEUM_BUNDLE } from "./assets/config";
import { TEUM_GOAL } from "./goal";

/** 틈 — 구 모양 세계를 끌어서 날아다니며 놀이기구·생물·조형물을 만나는 게임. 물풍선을 목표 수만큼 먹으면 깬다 */
export const TEUM: GameModule = {
  id: "teum",
  usesAvatar: true,
  thumbnail: "/events/teum/thumb.webp",
  goal: TEUM_GOAL,
  async load() {
    const manifestJob = fetchManifest(TEUM_BUNDLE);
    const gameJob = import("./game");
    const [assets, game] = await Promise.all([manifestJob, gameJob]);
    return { start: (canvas, host) => game.start(canvas, { assets, ...host }) };
  },
};

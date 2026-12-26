import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 받는 모델은 없다 — 비행기·도장·풍경·섬 모두 코드로 짓는다. 소리만 받는다

/** 에셋 주소: /events/day-off/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "day-off" };

/** 모델 목록(없다 — 아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리 */
export const SOUNDS: SoundSet<
  "stamp" | "gold" | "whoosh" | "hit" | "ping" | "gust" | "boing" | "win" | "land" | "plop" | "beep"
> = {
  id: "day-off",
  bundle: BUNDLE,
  volumes: {
    stamp: 0.6,
    gold: 0.6,
    whoosh: 0.16,
    hit: 0.7,
    ping: 0.5,
    gust: 0.4,
    boing: 0.5,
    win: 0.7,
    land: 0.6,
    plop: 0.7,
    beep: 0.5,
  },
  // 112bpm 의 16마디
  music: { volume: 0.24, from: 3.49, seconds: 34.286 },
};

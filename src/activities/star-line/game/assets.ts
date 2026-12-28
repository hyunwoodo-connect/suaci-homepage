import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/star-line)

/** 에셋 주소: /events/star-line/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "star-line" };

/** 소품 모델(없다 — 무대와 소품은 도형을 붙여 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리 */
export const SOUNDS: SoundSet<"link" | "bright" | "slip" | "drop" | "named" | "comet" | "win"> = {
  id: "star-line",
  bundle: BUNDLE,
  volumes: { link: 0.55, bright: 0.4, slip: 0.4, drop: 0.35, named: 0.6, comet: 0.5, win: 0.7 },
  // 72bpm 의 여덟 마디
  music: { volume: 0.2, from: 0, seconds: 26.667 },
};

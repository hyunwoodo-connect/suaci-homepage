import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/skip-monday)

/** 에셋 주소: /events/skip-monday/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "skip-monday" };

/** 주말 섬의 장난감 모델. 파일은 <이름>.glb */
export type ModelKey = "chair" | "duck";

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    chair: { file: "chair.glb", category: "beach", bytes: 80632 },
    duck: { file: "duck.glb", category: "beach", bytes: 44580 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "tick" | "jump" | "land" | "perfect" | "spring" | "fall" | "back" | "weekend" | "win"
> = {
  id: "skip-monday",
  bundle: BUNDLE,
  volumes: {
    tick: 0.34,
    jump: 0.5,
    land: 0.85,
    perfect: 0.75,
    spring: 0.7,
    fall: 0.36,
    back: 0.6,
    weekend: 0.8,
    win: 0.7,
  },
  // 116bpm 의 열두 마디
  music: { volume: 0.26, from: 2, seconds: 24.826 },
};

import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 받는 모델은 강아지 하나뿐이고, 풍경과 장애물은 코드로 짓는다(props·scenery-models)

/** 에셋 주소: /events/walkies/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "walkies" };

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    dog: { file: "dog.glb", category: "walkies", bytes: 101704 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "ball" | "jump" | "dash" | "fall" | "bark" | "flap" | "splash" | "turbo" | "smash" | "win"
> = {
  id: "walkies",
  bundle: BUNDLE,
  volumes: {
    ball: 0.75,
    jump: 0.22,
    dash: 0.22,
    fall: 0.75,
    bark: 0.5,
    flap: 0.7,
    splash: 0.8,
    turbo: 0.45,
    smash: 0.5,
    win: 0.6,
  },
  // 150bpm 의 20마디(32초)
  music: { volume: 0.26, from: 1.25, seconds: 31.998 },
};

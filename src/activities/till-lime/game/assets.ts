import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/till-lime). 과일과 가게는 코드로 그린다

/** 에셋 주소: /events/till-lime/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "till-lime" };

/** 소품 모델: 상자 밑에서 자는 고양이(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: { cat: { file: "cat.glb", category: "shop", bytes: 53592 } },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "pop" | "land" | "drop" | "lime" | "shake" | "spill" | "win" | "meow"
> = {
  id: "till-lime",
  bundle: BUNDLE,
  volumes: {
    pop: 0.55,
    land: 0.4,
    drop: 0.22,
    lime: 0.8,
    shake: 0.6,
    spill: 0.7,
    win: 0.7,
    meow: 0.4,
  },
  music: { volume: 0.24, from: 4, seconds: 25.7224 },
};

import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/toss-it)

/** 에셋 주소: /events/toss-it/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "toss-it" };

/** 소품 모델(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    cat: { file: "cat.glb", category: "office", bytes: 59136 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  | "crumple"
  | "whoosh"
  | "in"
  | "rim"
  | "floor"
  | "meow"
  | "oops"
  | "chime"
  | "fan"
  | "combo"
  | "win"
> = {
  id: "toss-it",
  bundle: BUNDLE,
  volumes: {
    crumple: 0.5,
    whoosh: 0.4,
    in: 0.9,
    rim: 0.6,
    floor: 0.5,
    meow: 0.5,
    oops: 0.28,
    chime: 0.4,
    fan: 0.35,
    combo: 0.45,
    win: 0.7,
  },
  // 112bpm 의 열여섯 마디
  music: { volume: 0.22, from: 0.9, seconds: 34.286 },
};

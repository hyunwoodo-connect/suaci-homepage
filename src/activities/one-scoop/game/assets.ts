import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 거의 모두 코드로 지어서 파일은 비둘기와 소리뿐이다(public/events/one-scoop)

/** 에셋 주소: /events/one-scoop/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "one-scoop" };

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    pigeon: { file: "pigeon.glb", category: "roof", bytes: 55420 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "drop" | "plop" | "snap" | "slip" | "splat" | "wobble" | "coo" | "wind" | "win"
> = {
  id: "one-scoop",
  bundle: BUNDLE,
  volumes: {
    drop: 0.35,
    plop: 0.75,
    snap: 0.42,
    slip: 0.35,
    splat: 0.7,
    wobble: 0.55,
    coo: 0.5,
    wind: 0.35,
    win: 0.65,
  },
  music: { volume: 0.26, from: 2.15, seconds: 34.286 },
};

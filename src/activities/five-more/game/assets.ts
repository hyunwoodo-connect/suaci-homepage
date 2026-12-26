import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/five-more). 방과 알람은 코드로 짓고 고양이만 받는다

/** 에셋 주소: /events/five-more/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "five-more" };

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: { cat: { file: "cat.glb", category: "bedroom", bytes: 63752 } },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "ring" | "buzz" | "off" | "cat" | "jolt" | "flop" | "pat" | "hop" | "win" | "mew" | "tear" | "low"
> = {
  id: "five-more",
  bundle: BUNDLE,
  volumes: {
    ring: 0.26,
    buzz: 0.34,
    off: 0.8,
    cat: 0.75,
    jolt: 0.6,
    flop: 0.75,
    pat: 0.6,
    hop: 0.3,
    win: 0.7,
    mew: 0.3,
    tear: 0.6,
    low: 0.5,
  },
  music: { volume: 0.22, from: 1.15, seconds: 25.737 },
};

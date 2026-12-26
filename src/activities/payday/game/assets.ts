import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 떨어지는 것과 금고는 코드로 짓고, 파일은 돼지저금통과 소리뿐이다(public/events/payday)

/** 에셋 주소: /events/payday/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "payday" };

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    piggy: { file: "piggy.glb", category: "prop", bytes: 55576 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "coin" | "gold" | "note" | "hit" | "oink" | "whoosh" | "magnet" | "bonus" | "win" | "drain"
> = {
  id: "payday",
  bundle: BUNDLE,
  volumes: {
    coin: 0.5,
    gold: 0.6,
    note: 0.5,
    hit: 0.7,
    oink: 0.55,
    whoosh: 0.35,
    magnet: 0.45,
    bonus: 0.6,
    win: 0.65,
    drain: 0.7,
  },
  music: { volume: 0.24, from: 9.73, seconds: 24 },
};

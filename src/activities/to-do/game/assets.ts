import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 방·포스트잇·공은 코드로 그리고, 여기에는 소리와 목록의 그림만 있다(public/events/to-do)

/** 에셋 주소: /events/to-do/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "to-do" };

/** 소품 모델은 없다 — 아바타만 받는다 */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리 */
export const SOUNDS: SoundSet<
  "tear" | "poof" | "tok" | "slap" | "split" | "stretch" | "oops" | "whoosh" | "win"
> = {
  id: "to-do",
  bundle: BUNDLE,
  volumes: {
    tear: 0.5,
    poof: 0.5,
    tok: 0.3,
    slap: 0.4,
    split: 0.6,
    stretch: 0.55,
    oops: 0.55,
    whoosh: 0.6,
    win: 0.7,
  },
  // 120bpm 의 열여섯 마디(앞 8초는 조용한 도입이라 한 번만 나온다)
  music: { volume: 0.24, from: 8, seconds: 32.022 },
};

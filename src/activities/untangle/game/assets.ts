import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/untangle). 책상·줄·고양이 발은 코드로 짓는다 — 받을 모델이 없다

/** 에셋 주소: /events/untangle/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "untangle" };

/** 소품 모델은 없다(아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  "grab" | "drop" | "tidy" | "snag" | "ting" | "deal" | "pin" | "meow" | "swat" | "click" | "win";

/** 소리 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "untangle",
  bundle: BUNDLE,
  volumes: {
    grab: 0.5,
    // drop·meow 는 소리가 빽빽해서(평균 -13dB, 다른 것은 -26dB 안팎) 같은 값이면 훨씬 크게 들린다
    drop: 0.26,
    tidy: 0.4,
    snag: 0.3,
    ting: 0.8,
    deal: 0.45,
    pin: 0.5,
    meow: 0.38,
    swat: 0.6,
    click: 0.35,
    win: 0.7,
  },
  // 104bpm 의 48박(열두 마디). 곡은 37초쯤에서 잦아들어 끝나므로 그 앞에서 되감는다 — 이음매 앞뒤의 소리 크기 흐름이 닮은 자리(상관 0.98)
  music: { volume: 0.22, from: 2.352, seconds: 27.686 },
};

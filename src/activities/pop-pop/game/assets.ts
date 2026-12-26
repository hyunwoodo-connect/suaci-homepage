import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 보이는 것은 모두 코드로 지어서 파일은 소리뿐이다(public/events/pop-pop)

/** 에셋 주소: /events/pop-pop/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "pop-pop" };

/** 모델 목록 — 받을 모델이 없다(아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  "pop1" | "pop2" | "pop3" | "big" | "squeak" | "rip" | "hiss" | "meow" | "puff" | "whoosh" | "win";

/** 소리 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "pop-pop",
  bundle: BUNDLE,
  volumes: {
    pop1: 0.6,
    pop2: 0.6,
    pop3: 0.55,
    big: 0.85,
    squeak: 0.3,
    rip: 0.55,
    hiss: 0.6,
    meow: 0.4,
    puff: 0.4,
    whoosh: 0.5,
    win: 0.6,
  },
  music: { volume: 0.22, from: 2.5, seconds: 32 },
};

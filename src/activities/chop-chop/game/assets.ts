import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/chop-chop). 캠핑장·통나무·도끼·불은 코드로 그린다

/** 에셋 주소: /events/chop-chop/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "chop-chop" };

/** 소품 모델: 통나무에 올라앉는 다람쥐(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: { squirrel: { file: "squirrel.glb", category: "camp", bytes: 62264 } },
};

/** 소리의 이름 */
export type SoundKey =
  "chop" | "thunk" | "yank" | "land" | "squeak" | "slip" | "gold" | "ignite" | "win";

/** 소리. 배경 음악은 112bpm — 8마디(17.143초)를 되돌린다 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "chop-chop",
  bundle: BUNDLE,
  volumes: {
    chop: 0.7,
    thunk: 0.75,
    yank: 0.5,
    land: 0.35,
    squeak: 0.55,
    slip: 0.5,
    gold: 0.6,
    ignite: 0.8,
    win: 0.7,
  },
  music: { volume: 0.32, from: 17.86, seconds: 17.143 },
};

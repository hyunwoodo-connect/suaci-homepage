import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 소리뿐이라 사이트와 같이 싣는다(public/events/sort-it). 베란다와 물건과 고양이는 코드로 그린다

/** 에셋 주소: /events/sort-it/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "sort-it" };

/** 소품 모델은 없다 — 받을 것은 내 아바타뿐이다 */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  | "toss"
  | "plunk"
  | "clink"
  | "thump"
  | "rustle"
  | "spit"
  | "peel"
  | "purr"
  | "yowl"
  | "land"
  | "win";

/** 소리 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "sort-it",
  bundle: BUNDLE,
  volumes: {
    toss: 0.3,
    plunk: 0.6,
    clink: 0.55,
    thump: 0.65,
    rustle: 0.6,
    spit: 0.6,
    peel: 0.6,
    purr: 0.55,
    yowl: 0.5,
    land: 0.6,
    win: 0.7,
  },
  music: { volume: 0.22, from: 0.03, seconds: 32 },
};

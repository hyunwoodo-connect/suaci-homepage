import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "big-splash" };

/** 받을 소품 모델: 없다(고래와 수영장은 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  | "puff"
  | "jet"
  | "spin"
  | "open"
  | "plip"
  | "ring"
  | "slap"
  | "ball"
  | "hic"
  | "gull"
  | "bonk"
  | "win";

/** 소리: 볼 부풀리기, 물줄기, 한 바퀴, 몸 펴기, 깨끗한 입수, PERFECT, 배치기, 만 채로 풍덩, 딸꾹, 갈매기, 부딪힘, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "big-splash",
  bundle: BUNDLE,
  volumes: {
    puff: 0.35,
    jet: 0.4,
    spin: 0.3,
    open: 0.35,
    plip: 0.5,
    ring: 0.4,
    slap: 0.75,
    ball: 0.6,
    hic: 0.5,
    gull: 0.35,
    bonk: 0.5,
    win: 0.6,
  },
  music: { volume: 0.2, from: 2, seconds: 32 },
};

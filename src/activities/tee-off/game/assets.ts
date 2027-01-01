import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "tee-off" };

/** 받을 소품 모델: 없다(코스와 공은 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  | "putt"
  | "bump"
  | "clink"
  | "boing"
  | "paper"
  | "lip"
  | "squish"
  | "stamp"
  | "splash"
  | "cup"
  | "pop"
  | "win";

/** 소리: 침, 벽, 머그컵, 의자·서랍, 종이, 구멍을 넘음, 얼굴이 붙음, 도장, 물, 들어감, 튀어나옴, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "tee-off",
  bundle: BUNDLE,
  volumes: {
    putt: 0.55,
    bump: 0.4,
    clink: 0.45,
    boing: 0.45,
    paper: 0.45,
    lip: 0.4,
    squish: 0.5,
    stamp: 0.6,
    splash: 0.5,
    cup: 0.6,
    pop: 0.45,
    win: 0.6,
  },
  music: { volume: 0.2, from: 2, seconds: 32 },
};

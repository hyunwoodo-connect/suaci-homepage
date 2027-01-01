import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "snowball" };

/** 받을 소품 모델: 없다(마당은 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  "rustle" | "snap" | "combo" | "bonk" | "oops" | "bark" | "ding" | "whoosh" | "plop" | "win";

/** 소리: 눈 밟기·물방울, 주움, 크기가 맞음, 튕김, 크기가 안 맞음, 강아지, 눈사람이 섬, 건너뜀·넉가래, 얹힘·눕기, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "snowball",
  bundle: BUNDLE,
  volumes: {
    rustle: 0.1,
    snap: 0.4,
    combo: 0.35,
    bonk: 0.45,
    oops: 0.3,
    bark: 0.4,
    ding: 0.5,
    whoosh: 0.35,
    plop: 0.5,
    win: 0.65,
  },
  music: { volume: 0.2, from: 2, seconds: 24.826 },
};

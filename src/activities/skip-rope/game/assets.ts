import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "skip-rope" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  | "slap"
  | "jump"
  | "note"
  | "perfect"
  | "land"
  | "fall"
  | "bonk"
  | "whoosh"
  | "meow"
  | "plop"
  | "win";

/** 소리: 줄이 땅을 침, 뛰기, 넘음, 딱 맞음, 쿵 내려앉음, 넘어짐, 머리 콩, 줄이 멈칫·새 판, 고양이, 눕기, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "skip-rope",
  bundle: BUNDLE,
  volumes: {
    slap: 0.4,
    jump: 0.3,
    note: 0.35,
    perfect: 0.4,
    land: 0.3,
    fall: 0.45,
    bonk: 0.5,
    whoosh: 0.35,
    meow: 0.45,
    plop: 0.5,
    win: 0.65,
  },
  music: { volume: 0.2, from: 3.49, seconds: 34.286 },
};

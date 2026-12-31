import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "karaoke" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey = "kick" | "chord" | "clap" | "note" | "miss" | "whoosh" | "plop" | "win";

/** 소리: 박자(쿵·짝)와 반주(chord)는 게임이 치고, 가락은 맞힌 손이 친다 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "karaoke",
  bundle: BUNDLE,
  volumes: {
    kick: 0.5,
    chord: 0.16,
    clap: 0.3,
    note: 0.5,
    miss: 0.35,
    whoosh: 0.35,
    plop: 0.5,
    win: 0.65,
  },
};

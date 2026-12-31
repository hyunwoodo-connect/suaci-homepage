import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "next-stop" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey = "bump" | "snap" | "chime" | "closing" | "miss" | "whoosh" | "win";

/** 소리: 부딪힘, 무사히 내림, 문이 열림, 문이 닫힘, 놓침, 열차가 떠남, 집 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "next-stop",
  bundle: BUNDLE,
  volumes: {
    bump: 0.35,
    snap: 0.45,
    chime: 0.45,
    closing: 0.35,
    miss: 0.4,
    whoosh: 0.45,
    win: 0.65,
  },
  music: { volume: 0.22, from: 1.25, seconds: 31.998 },
};

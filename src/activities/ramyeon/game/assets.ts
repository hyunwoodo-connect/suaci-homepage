import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "ramyeon" };

/** 받을 소품 모델은 없다(내 아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리: 보글보글 · 재료 넣기 · 넘침 · 식음 · 전화 · 한 그릇 완성 · 다 끓임 */
export const SOUNDS: SoundSet<"bubble" | "drop" | "spill" | "cold" | "buzz" | "bowl" | "win"> = {
  id: "ramyeon",
  bundle: BUNDLE,
  volumes: { bubble: 0.22, drop: 0.6, spill: 0.6, cold: 0.3, buzz: 0.4, bowl: 0.5, win: 0.7 },
  // 112bpm 의 열여섯 마디
  music: { volume: 0.2, from: 0.9, seconds: 34.286 },
};

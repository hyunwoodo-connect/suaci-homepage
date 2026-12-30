import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "no-lift" };

/** 받을 소품 모델: 우리 집 베란다에서 기다리는 고양이 */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: { cat: { file: "cat.glb", category: "home", bytes: 59136 } },
};

/** 소리: 밟음, 가운데, 놓침, 매트리스, 수건이 떨어짐, 바람, 우리 집 도착 */
export const SOUNDS: SoundSet<"plop" | "snap" | "slip" | "whoosh" | "rustle" | "wind" | "win"> = {
  id: "no-lift",
  bundle: BUNDLE,
  volumes: { plop: 0.4, snap: 0.5, slip: 0.5, whoosh: 0.5, rustle: 0.5, wind: 0.35, win: 0.65 },
  music: { volume: 0.22, from: 1.25, seconds: 31.998 },
};

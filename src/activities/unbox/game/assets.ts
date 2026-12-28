import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 소품과 고양이는 도형으로 지어 받을 모델이 없고, 소리만 사이트와 같이 싣는다(public/events/unbox)

/** 에셋 주소: /events/unbox/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "unbox" };

/** 받을 소품 모델은 없다 — 내 아바타만 받는다 */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리: 테이프 긋기 · 삐끗 · 상자가 열림 · 스티커 건너뛰기 · 고양이 · 다 뜯음 */
export const SOUNDS: SoundSet<"rip" | "slip" | "open" | "hop" | "meow" | "win"> = {
  id: "unbox",
  bundle: BUNDLE,
  volumes: { rip: 0.35, slip: 0.5, open: 0.7, hop: 0.5, meow: 0.4, win: 0.7 },
  // 100bpm 의 여덟 마디
  music: { volume: 0.2, from: 0, seconds: 19.2 },
};

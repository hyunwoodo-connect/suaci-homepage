import type { BundleAddress } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋은 사이트와 같이 싣는다(public/events/full-face): 얼굴과 자리 그림, 화장품 그림(item/), 소리

/** 에셋 주소: /events/full-face/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "full-face" };

/** 그림이 있는 곳 */
export const ART = `${BUNDLE.base}/${BUNDLE.version}`;

/** 소리: 제품 집기 · 톡 바름 · 한 가지 다 바름 · 사진 찍을 준비 · 셔터 */
export const SOUNDS: SoundSet<"pick" | "dab" | "done" | "ready" | "shutter"> = {
  id: "full-face",
  bundle: BUNDLE,
  volumes: { pick: 0.4, dab: 0.25, done: 0.5, ready: 0.6, shutter: 0.7 },
  // 배경 음악은 없다(bgm.mp3 는 소리 없는 2초) — 화장대는 조용한 곳이다
  music: { volume: 0, from: 0, seconds: 2 },
};

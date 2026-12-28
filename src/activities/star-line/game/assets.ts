import type { BundleAddress } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋 자리. 아직 도형만 있어서 받을 그림도 소리도 없다 — 소리판은 소리 끄기(refresh 공용)를 읽고 쓰려고 둔다

/** 에셋 주소: /events/star-line/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "star-line" };

/** 소리(아직 없다) */
export const SOUNDS: SoundSet<never> = {
  id: "star-line",
  bundle: BUNDLE,
  volumes: {},
  music: { volume: 0, from: 0, seconds: 1 },
};

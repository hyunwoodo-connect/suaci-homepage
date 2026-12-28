import type { BundleAddress } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 지금은 도형만 그린다 — 그림과 소리는 에셋 단계에서 public/events/unbox 에 넣는다

/** 에셋 주소: /events/unbox/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "unbox" };

/** 소리의 이름(아직 없다 — 에셋 단계에서 채운다) */
export type SoundKey = never;

/** 소리. 효과음이 없어도 소리 끄기(refresh 공용)는 이 판이 기억한다 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "unbox",
  bundle: BUNDLE,
  volumes: {},
  music: { volume: 0, from: 0, seconds: 1 },
};

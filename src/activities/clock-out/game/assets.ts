import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/clock-out) — 틈처럼 CDN 의 버전 폴더에 두지 않는다

/** 에셋 주소: /events/clock-out/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "clock-out" };

/** 소품 모델(색을 뺀 광택 장난감). 파일은 <이름>.glb */
export const MODEL_KEYS = ["boss", "worker", "desk", "copier", "plant", "cooler"] as const;

/** 소품 모델 하나 */
export type ModelKey = (typeof MODEL_KEYS)[number];

/** 모델 목록(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    boss: { file: "boss.glb", category: "office", bytes: 79088 },
    worker: { file: "worker.glb", category: "office", bytes: 87832 },
    desk: { file: "desk.glb", category: "office", bytes: 53312 },
    copier: { file: "copier.glb", category: "office", bytes: 67068 },
    plant: { file: "plant.glb", category: "office", bytes: 36580 },
    cooler: { file: "cooler.glb", category: "office", bytes: 35968 },
  },
};

/** 소리 */
export const SOUNDS: SoundSet<
  "step" | "hide" | "lift" | "turn" | "boost" | "caught" | "ding" | "doors" | "stamp" | "win"
> = {
  id: "clock-out",
  bundle: BUNDLE,
  volumes: {
    step: 0.22,
    hide: 0.7,
    lift: 0.3,
    turn: 0.4,
    boost: 0.5,
    caught: 0.7,
    ding: 0.5,
    doors: 0.4,
    stamp: 0.9,
    win: 0.7,
  },
  music: { volume: 0.24, from: 2.15, seconds: 34.29 },
};

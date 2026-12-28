import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋: 소리와 소품 모델. 작아서 사이트와 같이 싣는다(public/events/first-out)

/** 에셋 주소: /events/first-out/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "first-out" };

/** 받을 소품 모델(bytes 는 받는 동안의 진행 막대에 쓴다): 장난감 차 · 버스 · 짝인 양 · 길 건너 정류장 · 화단의 꽃 */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    car: { file: "car.glb", category: "lot", bytes: 79984 },
    bus: { file: "bus.glb", category: "lot", bytes: 120508 },
    sheep: { file: "sheep.glb", category: "lot", bytes: 71528 },
    stop: { file: "stop.glb", category: "lot", bytes: 82180 },
    flower: { file: "flower.glb", category: "lot", bytes: 63716 },
  },
};

/** 소품 모델의 이름 */
export type ModelKey = "car" | "bus" | "sheep" | "stop" | "flower";

/** 소리: 밀기 · 차가 서는 통 · 쿵 하고 휘청 · 전화벨 · 굴러온다 · 붙잡기 · 떨어져 놓이는 톡 · 부릉 · 깼다 */
export const SOUNDS: SoundSet<
  "push" | "thunk" | "flop" | "ring" | "uhoh" | "catch" | "pop" | "vroom" | "win"
> = {
  id: "first-out",
  bundle: BUNDLE,
  volumes: {
    push: 0.5,
    thunk: 0.55,
    flop: 0.5,
    ring: 0.4,
    uhoh: 0.45,
    catch: 0.55,
    pop: 0.35,
    vroom: 0.5,
    win: 0.6,
  },
  // 104bpm 의 여덟 마디
  music: { volume: 0.2, from: 0.05, seconds: 18.4615 },
};

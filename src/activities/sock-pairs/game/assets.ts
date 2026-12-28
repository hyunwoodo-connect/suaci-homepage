import type * as THREE from "three";

import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 고양이·침대·바구니는 모델로 받고, 양말·서랍장·방은 코드로 빚는다. 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/sock-pairs)

/** 에셋 주소: /events/sock-pairs/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "sock-pairs" };

/** 소품 모델(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    cat: { file: "cat.glb", category: "room", bytes: 79532 },
    bed: { file: "bed.glb", category: "room", bytes: 79020 },
    basket: { file: "basket.glb", category: "room", bytes: 56440 },
  },
};

/** 받은 소품 모델들 */
export type Props = Record<"cat" | "bed" | "basket", THREE.Group>;

/** 소리: 뒤집기 · 맞춤 · 놓침 · 자리 바꾸기 · 꺼내 가기 · 풀썩(앉기·눕기) · 고양이 치기 · 야옹 · 빨래 쏟아짐 · 서랍 닫힘 · 끝 */
export const SOUNDS: SoundSet<
  "flip" | "match" | "miss" | "swap" | "swipe" | "plop" | "pat" | "mew" | "pour" | "shut" | "win"
> = {
  id: "sock-pairs",
  bundle: BUNDLE,
  volumes: {
    flip: 0.5,
    match: 0.55,
    miss: 0.5,
    swap: 0.45,
    swipe: 0.5,
    plop: 0.7,
    pat: 0.6,
    mew: 0.4,
    pour: 0.45,
    shut: 0.8,
    win: 0.6,
  },
  // 여덟 마디(분당 92박)가 한 바퀴 — 파일의 1초부터 돈다(앞머리의 빈 틈을 피한다)
  music: { volume: 0.2, from: 1, seconds: 20.8696 },
};

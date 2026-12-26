import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 방과 알림은 코드로 지어서 받을 모델이 없고, 소리만 사이트와 같이 싣는다(public/events/do-not-disturb)

/** 에셋 주소: /events/do-not-disturb/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "do-not-disturb" };

/** 받을 소품 모델은 없다(내 아바타만 받는다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리: 긋기 · 꺼짐 · 알림 · 진동 · 반가운 것을 그음 · 한 획 덤 · 반가운 알림 · 다 끔 */
export const SOUNDS: SoundSet<
  "swish" | "pop" | "ping" | "buzz" | "oops" | "combo" | "bell" | "win"
> = {
  id: "do-not-disturb",
  bundle: BUNDLE,
  volumes: {
    swish: 0.32,
    pop: 0.7,
    ping: 0.16,
    buzz: 0.2,
    oops: 0.7,
    combo: 0.5,
    bell: 0.4,
    win: 0.8,
  },
  music: { volume: 0.22, from: 4.32, seconds: 25.944 },
};

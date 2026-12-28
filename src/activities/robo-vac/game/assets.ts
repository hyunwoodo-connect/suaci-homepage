import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋: 소품은 모두 도형으로 조립해서 받을 모델이 없고, 소리만 사이트와 같이 싣는다(public/events/robo-vac)

/** 에셋 주소: /events/robo-vac/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "robo-vac" };

/** 받을 소품 모델은 없다 */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey = "go" | "eat" | "bonk" | "sock" | "bump" | "tick" | "turbo" | "win";

/** 소리 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "robo-vac",
  bundle: BUNDLE,
  volumes: {
    go: 0.3,
    eat: 0.5,
    bonk: 0.6,
    sock: 0.6,
    bump: 0.5,
    tick: 0.45,
    turbo: 0.5,
    win: 0.7,
  },
  // 96bpm 의 여덟 마디(파일의 가운데 20초가 이음매 없이 돈다)
  music: { volume: 0.2, from: 20, seconds: 20 },
};

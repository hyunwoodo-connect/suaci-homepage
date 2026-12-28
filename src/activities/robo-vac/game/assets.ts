import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 청소기와 거실의 소품, 짝(양 인형)은 힉스필드에 만들어 둔 장난감 모델을 줄여서 쓴다 —
// 모두 합쳐 1MB 가 안 되어 사이트와 같이 싣는다(public/events/robo-vac)

/** 에셋 주소: /events/robo-vac/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "robo-vac" };

/** 소품 모델(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    bot: { file: "bot.glb", category: "den", bytes: 124016 },
    sofa: { file: "sofa.glb", category: "den", bytes: 46584 },
    sheep: { file: "sheep.glb", category: "den", bytes: 36116 },
    macaron: { file: "macaron.glb", category: "den", bytes: 48352 },
    teapot: { file: "teapot.glb", category: "den", bytes: 48168 },
    teacup: { file: "teacup.glb", category: "den", bytes: 39728 },
    flower: { file: "flower.glb", category: "den", bytes: 42860 },
    mushroom: { file: "mushroom.glb", category: "den", bytes: 49160 },
    dice: { file: "dice.glb", category: "den", bytes: 71564 },
    top: { file: "top.glb", category: "den", bytes: 67588 },
    gift: { file: "gift.glb", category: "den", bytes: 79728 },
  },
};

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

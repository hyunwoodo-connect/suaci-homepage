import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "cart-run" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  "turn" | "skid" | "pick" | "perfect" | "crash" | "thud" | "zone" | "win" | "tick";

/** 소리: 꺾기, 젖은 바닥, 담기, 딱 붙어 꺾기, 박기, 다시 달리기, 구역 바뀜, 다 담음, 문 닫기 직전의 째깍 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "cart-run",
  bundle: BUNDLE,
  volumes: {
    turn: 0.3,
    skid: 0.3,
    pick: 0.35,
    perfect: 0.4,
    crash: 0.5,
    thud: 0.35,
    zone: 0.35,
    win: 0.65,
    tick: 0.16,
  },
  music: { volume: 0.2, from: 9.73, seconds: 24 },
};

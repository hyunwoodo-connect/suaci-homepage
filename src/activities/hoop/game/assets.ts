import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "hoop" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey = "spin" | "combo" | "snap" | "drop" | "meow" | "plop" | "win";

/** 소리: 쓸기, 열 바퀴, 처짐과 고양이의 새 후프, 떨어뜨림, 고양이, 몸에 걸림과 눕기, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "hoop",
  bundle: BUNDLE,
  volumes: { spin: 0.2, combo: 0.4, snap: 0.4, drop: 0.4, meow: 0.45, plop: 0.5, win: 0.65 },
  music: { volume: 0.2, from: 0.9, seconds: 34.286 },
};

import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "claw" };

/** 받을 소품 모델: 없다(기계와 인형은 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  "whoosh" | "plop" | "snap" | "slip" | "squeak" | "in" | "oops" | "meow" | "win";

/** 소리: 떨어짐, 풍덩, 척척 붙음, 놓침, 인형, 통에 들어감, 선인장, 고양이, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "claw",
  bundle: BUNDLE,
  volumes: {
    whoosh: 0.4,
    plop: 0.5,
    snap: 0.45,
    slip: 0.45,
    squeak: 0.4,
    in: 0.5,
    oops: 0.5,
    meow: 0.45,
    win: 0.65,
  },
  music: { volume: 0.2, from: 2.5, seconds: 32 },
};

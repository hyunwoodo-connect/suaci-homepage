import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "laundry" };

/** 받을 소품 모델: 길에 앉은 고양이(못 받으면 도형으로 세운 고양이가 그대로 있다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: { cat: { file: "cat.glb", category: "home", bytes: 59136 } },
};

/** 소리: 걸림(야옹·앗), 살금 통과, 러그, 엎음, 다시 갬, 선반에 턱, 문 쿵, 다 넣음, 넘어가기 직전의 삐걱 */
export const SOUNDS: SoundSet<
  "meow" | "oops" | "whoosh" | "rustle" | "spill" | "chime" | "shelf" | "door" | "win" | "creak"
> = {
  id: "laundry",
  bundle: BUNDLE,
  volumes: {
    meow: 0.5,
    oops: 0.3,
    whoosh: 0.35,
    rustle: 0.5,
    spill: 0.55,
    chime: 0.35,
    shelf: 0.7,
    door: 0.7,
    win: 0.65,
    creak: 0.28,
  },
  // 빌려 온 배경 음악의 한 바퀴
  music: { volume: 0.2, from: 0.03, seconds: 32 },
};

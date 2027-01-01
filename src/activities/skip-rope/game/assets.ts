import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

/** 이 게임의 파일이 놓인 곳 */
export const BUNDLE: BundleAddress = { base: "/events", version: "skip-rope" };

/** 받을 소품 모델: 없다(무대는 모두 코드로 만든다) */
export const MODELS: Manifest = { version: BUNDLE.version, assets: {} };

/** 소리의 이름 */
export type SoundKey =
  | "slap"
  | "hat"
  | "bass"
  | "tick"
  | "jump"
  | "note"
  | "perfect"
  | "land"
  | "fall"
  | "whoosh"
  | "meow"
  | "plop"
  | "win";

/** 소리: 박자는 줄이 친다(바닥을 치는 slap, 머리 위를 스치는 hat, 낮은 음 bass) — 빠르기가 바뀌어 이어 도는 배경 음악은 없다. 곰이 세는 tick, 뛰기, 넘음, 딱 맞음, 내려섬, 넘어짐, 새 구간, 고양이, 눕기, 깸 */
export const SOUNDS: SoundSet<SoundKey> = {
  id: "skip-rope",
  bundle: BUNDLE,
  volumes: {
    slap: 0.4,
    hat: 0.12,
    bass: 0.26,
    tick: 0.4,
    jump: 0.25,
    note: 0.35,
    perfect: 0.4,
    land: 0.25,
    fall: 0.45,
    whoosh: 0.35,
    meow: 0.45,
    plop: 0.5,
    win: 0.65,
  },
};

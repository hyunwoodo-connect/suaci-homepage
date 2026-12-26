import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { SoundKey } from "./assets";
import type { Dir } from "./items";

// 손맛의 재료: 통마다 다른 소리, 이어 맞힐수록 오르는 음, 손에 오는 떨림

/** 통마다 다른 소리 */
export const BIN_SOUNDS: Readonly<Record<Dir, SoundKey>> = {
  left: "plunk",
  right: "clink",
  up: "thump",
  down: "rustle",
};

/** 이어 맞힐수록 오르는 음(반음) — 한 옥타브를 올라가 머문다 */
const SCALE: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12];

/** combo 번째로 이어 맞힌 소리의 빠르기(1 = 제 음) */
export function pitchOf(combo: number): number {
  const step = Math.min(SCALE.length, combo) - 1,
    note = SCALE[step] ?? 0;
  return 2 ** (note / 12);
}

/** 손에 오는 작은 떨림(되는 기기에서만). 움직임 줄이기를 켰으면 뺀다 */
export function vibrate(ms: number) {
  if (REDUCED_MOTION || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(ms);
}

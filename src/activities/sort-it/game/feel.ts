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

/** 이어 맞힐수록 오르는 음(반음) — 한 옥타브를 오른 뒤에는 위의 네 음을 되풀이해 오른다 */
const SCALE: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12];
const TOP_NOTES = 4;

/** combo 번째로 이어 맞힌 소리의 빠르기(1 = 제 음) */
export function pitchOf(combo: number): number {
  const over = combo - SCALE.length,
    from = SCALE.length - TOP_NOTES,
    // 꼭대기에 닿은 뒤: 솔 라 시 도, 솔 라 시 도
    step = over <= 0 ? combo - 1 : from + ((over - 1) % TOP_NOTES),
    note = SCALE[step] ?? 0;
  return 2 ** (note / 12);
}

/** 손에 오는 작은 떨림(되는 기기에서만). 움직임 줄이기를 켰으면 뺀다 */
export function vibrate(ms: number) {
  if (REDUCED_MOTION || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(ms);
}

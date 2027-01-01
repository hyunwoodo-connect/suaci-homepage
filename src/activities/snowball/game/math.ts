import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Spot } from "./town";

/** 두 자리 사이의 거리 */
export function distance(a: Spot, b: Spot): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

/** 세운 판을 땅에 눕히는 돌림(rad) */
export const FLAT = -Math.PI / 2;

/** 살랑임·맥박·들썩임처럼 꾸미기만 하는 움직임의 크기에 곱한다 — 움직임 줄이기에서는 0 */
export const LIVELY = REDUCED_MOTION ? 0 : 1;

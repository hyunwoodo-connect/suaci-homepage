import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Spot } from "./town";

/** 두 자리 사이의 거리 */
export function distance(a: Spot, b: Spot): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

/** low 와 high 사이로 자른다 */
export function clamp(value: number, low: number, high: number): number {
  const capped = Math.min(high, value);
  return Math.max(low, capped);
}

/** dt 초 동안 rate 의 빠르기로 다가가는 몫(0..1) — 화면 빠르기가 달라도 같은 느낌 */
export function ease(rate: number, dt: number): number {
  const fade = -rate * dt;
  return 1 - Math.exp(fade);
}

/** 세운 판을 땅에 눕히는 돌림(rad) */
export const FLAT = -Math.PI / 2;

/** 살랑임·맥박·들썩임처럼 꾸미기만 하는 움직임의 크기에 곱한다 — 움직임 줄이기에서는 0 */
export const LIVELY = REDUCED_MOTION ? 0 : 1;

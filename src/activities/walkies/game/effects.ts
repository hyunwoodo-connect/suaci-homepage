import type { Burst as BitBurst } from "./bits";
import type { ThingKind } from "./course";
import * as C from "./palette";

// 순간마다 흩뿌리는 것의 모양을 모은 표

/** 흩뿌리는 모양 하나 */
export type Burst = BitBurst;

/** 강아지가 그것을 넘을 때 뛰는 높이(m) — 없으면 넘지 않는다 */
export const HOP_HEIGHTS: Partial<Record<ThingKind, number>> = {
  bench: 0.75,
  stroller: 1.6,
  cart: 2.3,
  puddle: 0.3,
};

const DUSTY = [C.WHITE, "#fff3dd", "#f3e6cf"] as const;

/** 공을 주웠다 */
export const POP: Burst = { count: 9, colors: [C.BALL, C.WHITE, C.YELLOW], size: 0.085, spread: 3, rise: 3.4, seconds: 0.5, weight: 0.9, forward: 9 }; // prettier-ignore
/** 뼈다귀를 먹었다 */
export const TREAT: Burst = { count: 22, colors: [C.WHITE, C.YELLOW, C.ORANGE], size: 0.08, spread: 5, rise: 4.4, seconds: 0.75, weight: 0.8, forward: 9 }; // prettier-ignore
/** 폭주해서 부쉈다 */
export const SPLINTER: Burst = { count: 14, colors: [C.WOOD, C.RED, C.YELLOW, C.WHITE], size: 0.1, spread: 5, rise: 5.5, seconds: 0.8, weight: 1, forward: 7 }; // prettier-ignore
/** 넘어졌다 */
export const CRASH: Burst = { count: 16, colors: DUSTY, size: 0.12, spread: 3.2, rise: 1.6, seconds: 0.7, weight: 0.05 }; // prettier-ignore
/** 떨어뜨린 공(수는 떨어뜨린 만큼) */
export const DROPPED: Burst = { count: 2, colors: [C.BALL], size: 0.3, spread: 2.6, rise: 5.5, seconds: 1.3, weight: 1.5 }; // prettier-ignore
/** 튀어 나간다 */
export const LAUNCH: Burst = { count: 8, colors: DUSTY, size: 0.14, spread: 2.4, rise: 1.4, seconds: 0.6, weight: 0.05 }; // prettier-ignore
/** 줄을 바꾸거나 뛰어오른다 */
export const SKID: Burst = { count: 5, colors: DUSTY, size: 0.075, spread: 1.6, rise: 1, seconds: 0.4, weight: 0.05 }; // prettier-ignore
/** 땅에 떨어진다 */
export const LAND: Burst = { count: 8, colors: DUSTY, size: 0.085, spread: 2.6, rise: 0.8, seconds: 0.45, weight: 0.05 }; // prettier-ignore
/** 발꿈치가 끌리는 먼지 */
export const DUST: Burst = { count: 2, colors: DUSTY, size: 0.05, spread: 0.7, rise: 0.9, seconds: 0.32, weight: 0.05 }; // prettier-ignore
/** 꽃잎 깔린 길의 먼지 */
export const PETAL_DUST: Burst = { ...DUST, colors: [C.WHITE, "#ffe3ec", "#fff3dd"] };
/** 웅덩이 */
export const SPLASH: Burst = { count: 18, colors: [C.WATER, C.WATER_LIGHT, C.WHITE], size: 0.12, spread: 2.6, rise: 4.6, seconds: 0.6, weight: 1.2 }; // prettier-ignore
/** 물 묻은 발 */
export const SPRAY: Burst = { ...DUST, colors: [C.WATER, C.WATER_LIGHT], weight: 0.7, rise: 2 };
/** 비둘기가 남긴 깃털 */
export const FEATHER: Burst = { count: 10, colors: [C.WHITE, "#d5deea"], size: 0.075, spread: 2.4, rise: 2.4, seconds: 1.1, weight: 0.32, forward: 4 }; // prettier-ignore
/** 스무 개를 다 모았다 */
export const CONFETTI: Burst = { count: 60, colors: [C.BALL, C.BALL, C.WHITE, C.BLOSSOM], size: 0.17, spread: 4.5, rise: 8.5, seconds: 1.8, weight: 1, forward: 1 }; // prettier-ignore

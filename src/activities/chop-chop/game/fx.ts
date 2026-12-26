import type { Burst } from "./bits";
import { FLAME, GOLD, HEARTWOOD, KNOT, WATER } from "./palette";

// 터지는 조각의 모양들: 무엇이 얼마나, 어떤 색으로, 얼마나 세게 튀나

/** 쪼갰을 때의 나무 부스러기 */
export const CHIPS: Burst = {
  count: 9,
  color: HEARTWOOD,
  speed: 2.2,
  rise: 3.2,
  size: 0.06,
  life: 0.7,
};
/** 굵은 통나무에 금이 갈 때·내려앉을 때의 작은 부스러기 */
export const DUST: Burst = {
  count: 4,
  color: "#e9c9a0",
  speed: 1.1,
  rise: 1.2,
  size: 0.04,
  life: 0.4,
};
/** 옹이에 박혔을 때 튀는 껍질 */
export const BARK_BITS: Burst = {
  count: 6,
  color: KNOT,
  speed: 1.6,
  rise: 2.4,
  size: 0.05,
  life: 0.6,
};
/** 젖은 통나무가 돌 때의 물방울 */
export const DROPS: Burst = {
  count: 10,
  color: WATER,
  speed: 2,
  rise: 2,
  size: 0.045,
  life: 0.5,
};
/** 젖은 통나무에서 떨어지는 물방울(기다리는 동안 내내) */
export const DRIP: Burst = {
  count: 2,
  color: WATER,
  speed: 0.7,
  rise: 0.9,
  size: 0.04,
  life: 0.45,
};
/** 금빛 장작의 반짝이 */
export const GLITTER: Burst = {
  count: 16,
  color: GOLD,
  speed: 2,
  rise: 2.6,
  size: 0.07,
  life: 0.8,
  isGlow: true,
};
/** 박자가 붙었을 때 도끼 끝에서 튀는 불티 */
export const SPARKS: Burst = {
  count: 5,
  color: FLAME[0],
  speed: 1.8,
  rise: 2,
  size: 0.045,
  life: 0.4,
  isGlow: true,
};
/** 마지막 장작: 크게 터지는 부스러기와 불티 */
export const FINALE: readonly Burst[] = [
  { count: 26, color: HEARTWOOD, speed: 3.4, rise: 4.6, size: 0.08, life: 1.1 },
  { count: 22, color: FLAME[1], speed: 3, rise: 4.2, size: 0.09, life: 1.2, isGlow: true },
  { count: 18, color: FLAME[0], speed: 2.4, rise: 5, size: 0.07, life: 1.3, isGlow: true },
];
/** 불이 붙는 순간 */
export const IGNITE: Burst = {
  count: 24,
  color: FLAME[1],
  speed: 1.6,
  rise: 3.4,
  size: 0.07,
  life: 1.1,
  isGlow: true,
};

// 과일의 차례: 같은 것 둘이 닿으면 다음 것 하나가 된다. 끝은 라임이다

/** 과일 하나의 규칙 */
export interface Fruit {
  key: FruitKey;
  /** 반지름(m) */
  r: number;
}

/** 과일의 이름(작은 것부터) */
export type FruitKey = "blueberry" | "cherry" | "tangerine" | "apple" | "peach" | "melon" | "lime";

/** 작은 것부터 라임까지 */
export const FRUITS: readonly Fruit[] = [
  { key: "blueberry", r: 0.144 },
  { key: "cherry", r: 0.2 },
  { key: "tangerine", r: 0.28 },
  { key: "apple", r: 0.372 },
  { key: "peach", r: 0.474 },
  { key: "melon", r: 0.595 },
  { key: "lime", r: 0.763 },
];

/** 라임의 단계 */
export const LIME_TIER = FRUITS.length - 1;

/** 그 단계의 반지름(m) */
export function radiusOf(tier: number): number {
  return FRUITS[tier].r;
}

/** 블루베리로 치면 몇 알인가 — 한 단계 오를 때마다 두 배다 */
export function berriesOf(tier: number): number {
  return 2 ** tier;
}

// 판정에 쓰는 치수와 빠르기. 높이는 바닥 0 에서 천장 CEIL 까지(m), 길은 +x 로 끝없이 간다

/** 날 수 있는 높이의 끝(m) */
export const FLOOR = 0,
  CEIL = 9;
/** 비행기 몸의 반지름(m) — 바닥·천장에는 이만큼 떨어져 스친다 */
export const BODY = 0.45;
/** 꾹 누르면 오르고 떼면 내려가는 기울기의 끝(1m 가는 동안 오르는 m) */
export const CLIMB = 0.8;
/** 기울기가 바뀌는 데 드는 거리(m). 시간이 아니라 거리로 재서, 빨라져도 같은 손놀림이 같은 물결을 그린다 */
export const TURN = 1.15;
/** 바람이 없을 때와 가득할 때의 빠르기(m/초) */
export const BASE_SPEED = 6.7,
  TOP_SPEED = 10;
/** 도장이 손에 닿는 거리(m) — 그림보다 넉넉하다 */
export const PICK = 1.05;
/** 바람이 하나도 없을 때 닿는 거리(m) — 바람이 찰수록 PICK 으로 줄어든다 */
export const CALM_PICK = 1.45;
/** 판의 첫머리에는 더 멀리서도 닿는다(m) — 처음 잡는 손이 빈손으로 지나가지 않게. EASY_UNTIL(m)까지 줄어든다 */
export const EASY_PICK = 1.7,
  EASY_UNTIL = 42;
/** 회사에서 날아온 것에 부딪히는 거리(m, 가운데끼리) — 그림이 살짝 겹쳐도 봐준다 */
export const BUMP = 0.82;
/** 도장이 놓이는 간격(m) */
export const STEP = 2.5;
/** 금빛 도장 하나의 값 */
export const GOLD_WORTH = 4;

/** a 에서 b 로 t(0..1)만큼 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 0..1 로 가둔다 */
export function clamp01(value: number): number {
  if (value < 0) return 0;
  return value > 1 ? 1 : value;
}

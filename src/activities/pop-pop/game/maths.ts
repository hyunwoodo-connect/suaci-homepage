// 여러 곳에서 쓰는 작은 셈

/** 흔들림: 시간에 따라 -1..1 을 오간다(rate: 빠르기) */
export function swing(time: number, rate: number): number {
  const phase = time * rate;
  return Math.sin(phase);
}

/** 값을 0..1 로 가둔다 */
export function unit(value: number): number {
  if (value < 0) return 0;
  return value > 1 ? 1 : value;
}

/** 시간이 흐른 만큼 줄인다 — 0 아래로는 안 내려간다(rate: 초당 줄어드는 양) */
export function drain(value: number, rate: number, dt: number): number {
  const next = value - rate * dt;
  return next > 0 ? next : 0;
}

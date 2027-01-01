// 여러 곳에서 쓰는 작은 셈

/** 시간이 흐른 만큼 줄인다 — 0 아래로는 안 내려간다(rate: 초당 줄어드는 양) */
export function drain(value: number, rate: number, dt: number): number {
  const next = value - rate * dt;
  return next > 0 ? next : 0;
}

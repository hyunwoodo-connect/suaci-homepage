// 여러 파일이 같이 쓰는 작은 셈

/** 두 점 (ax, ay)·(bx, by) 사이의 거리 */
export function gapOf(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx,
    dy = ay - by;
  return Math.hypot(dx, dy);
}

/** 값을 low..high 안에 가둔다 */
export function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  return value > high ? high : value;
}

/** 시간에 따라 -1..1 을 오가는 물결(rate 는 빠르기, phase 는 어긋남) */
export function swing(time: number, rate: number, phase = 0): number {
  const angle = time * rate + phase;
  return Math.sin(angle);
}

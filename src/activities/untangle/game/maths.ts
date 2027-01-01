// 여러 파일이 같이 쓰는 작은 셈

/** 두 점 (ax, ay)·(bx, by) 사이의 거리 */
export function gapOf(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx,
    dy = ay - by;
  return Math.hypot(dx, dy);
}

/** 각도의 차이를 가까운 쪽으로 도는 값(-π ~ π)으로 줄인다 */
export function shortest(angle: number): number {
  const up = Math.sin(angle),
    along = Math.cos(angle);
  return Math.atan2(up, along);
}

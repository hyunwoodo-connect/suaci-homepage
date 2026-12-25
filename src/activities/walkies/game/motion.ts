// 움직임에 되풀이해 쓰는 작은 셈

/** 시각 time 에 1초에 rate 라디안씩 도는 물결(-1..1). shift 는 어긋남(라디안) */
export function wave(time: number, rate: number, shift = 0): number {
  const phase = time * rate + shift;
  return Math.sin(phase);
}

/** 남은 시간을 dt 만큼 줄인다(0 밑으로는 가지 않는다) */
export function countDown(left: number, dt: number): number {
  const rest = left - dt;
  return Math.max(0, rest);
}

/** 초당 rate 만큼 다가가는 비율(0..1) — 이번 프레임의 몫 */
export function portion(dt: number, rate: number): number {
  const share = dt * rate;
  return Math.min(1, share);
}

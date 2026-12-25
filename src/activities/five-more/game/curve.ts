// 움직임에 쓰는 작은 셈

/** 0 과 1 사이로 자른다 */
export function unit(value: number): number {
  const above = Math.max(0, value);
  return Math.min(1, above);
}

/** 흔들림: 1초에 rate 라디안씩 돌며 -size..size 를 오간다. shift 는 어긋난 만큼 */
export function swing(time: number, rate: number, size = 1, shift = 0): number {
  const phase = time * rate + shift;
  return Math.sin(phase) * size;
}

/** 솟았다 돌아오는 언덕: share 0 → 1 동안 0 → 1 → 0 */
export function hill(share: number): number {
  return swing(share, Math.PI);
}

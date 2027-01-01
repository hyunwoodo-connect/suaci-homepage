// 움직임에 되풀이해 쓰는 작은 셈

/** 0..1 의 뒤죽박죽 값 — 같은 수에는 늘 같은 값 */
export function hash(n: number): number {
  const angle = n * 127.1 + 311.7,
    s = Math.sin(angle) * 43758.5453;
  return s - Math.floor(s);
}

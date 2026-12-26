// 움직임에 되풀이해 쓰는 작은 셈

/** 시각 time 에 1초에 rate 라디안씩 도는 물결(-1..1). shift 는 어긋남(라디안) */
export function wave(time: number, rate: number, shift = 0): number {
  const phase = time * rate + shift;
  return Math.sin(phase);
}

/** 프레임 길이(dt)가 달라도 같은 빠르기로 다가가게 하는 섞는 비율 */
export function ease(rate: number, dt: number): number {
  const decay = -rate * dt;
  return 1 - Math.exp(decay);
}

/** 0..1 을 느리게 떠나 느리게 닿게 */
export function smooth(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

/** value 를 0..span 안으로 접는다 */
export function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

/** 0..1 의 뒤죽박죽 값 — 같은 수에는 늘 같은 값 */
export function hash(n: number): number {
  const angle = n * 127.1 + 311.7,
    s = Math.sin(angle) * 43758.5453;
  return s - Math.floor(s);
}

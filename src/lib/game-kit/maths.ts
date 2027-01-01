// 여러 게임이 같이 쓰는 작은 셈. 프레임 길이에 맞춰 다가가는 몫(ease)은 lib/avatar/motion 에 있다

/** 값을 low..high 안에 가둔다 */
export function clamp(value: number, low: number, high: number): number {
  if (value < low) return low;
  return value > high ? high : value;
}

/** 값을 0..1 안에 가둔다 */
export function unit(value: number): number {
  return clamp(value, 0, 1);
}

/** 0..1 을 느리게 떠나 느리게 닿게 */
export function smooth(share: number): number {
  const x = unit(share);
  return x * x * (3 - 2 * x);
}

/** value 를 0..span 안으로 접는다(음수도) */
export function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

/** 시간에 따라 -1..1 을 오가는 물결. rate: 1초에 도는 라디안, shift: 어긋난 만큼(라디안) */
export function swing(time: number, rate: number, shift = 0): number {
  const phase = time * rate + shift;
  return Math.sin(phase);
}

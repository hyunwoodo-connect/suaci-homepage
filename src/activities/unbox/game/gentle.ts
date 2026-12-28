// "살살" 구간의 판정: 칼이 얼마나 빨리 가는가. 벽시계(손길이 온 때)와 칼이 테이프를 따라간 길이로 잰다.
// 한 번의 움직임이 아니라 짧은 창의 평균으로 본다 — 화면이 끊겨 움직임이 한꺼번에 몰려 와도 천천히 그은 손은 억울하지 않다

/** "살살" 구간에서 칼이 이보다 빠르면(상자 칸/초) 삐끗 — 390 폭 폰에서 초당 165px 쯤.
 * 화면의 px 이 아니라 상자 칸으로 잰다: 어느 폰에서든 구간을 지나는 데 드는 시간이 같다 */
export const GENTLE_SPEED = 135;
/** 빠르기를 재는 창(초) */
const WINDOW = 0.24;
/** 이보다 짧은 사이(초)는 이만큼으로 친다 — 같은 때에 몰려 온 움직임을 끝없이 빠른 것으로 보지 않는다 */
const SHORTEST = 0.08;

/** 칼이 지나간 한 자리: 그때(초)와 거기까지 뜯은 길이 */
export interface Stride {
  at: number;
  along: number;
}

/** 지나간 자리들에 새 자리를 더한다. 창보다 오래된 것은 버리되, 창이 시작되는 자리 하나는 남긴다(거기서부터 잰다) */
export function stride(strides: readonly Stride[], at: number, along: number): Stride[] {
  const from = at - WINDOW,
    old = strides.filter((one) => one.at < from),
    fresh = strides.filter((one) => one.at >= from),
    base = old.slice(-1);
  return [...base, ...fresh, { at, along }];
}

/** 지나간 자리들로 본 칼의 빠르기(상자 칸/초). 자리가 하나뿐이면 0 */
export function speedOf(strides: readonly Stride[]): number {
  if (strides.length < 2) return 0;
  const first = strides[0],
    last = strides[strides.length - 1],
    span = last.at - first.at,
    seconds = Math.max(span, SHORTEST);
  return (last.along - first.along) / seconds;
}

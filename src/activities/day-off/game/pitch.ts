// 소리의 높낮이: 이어 모을수록 한 칸씩 오르고, 같은 소리도 날 때마다 조금씩 다르다

/** 이어 모을 때 소리가 한 칸씩 오르는 음(오음계, 반음 수) */
const SCALE: readonly number[] = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

/** chain 번째로 이어 모은 도장의 소리 높이(빠르기의 배) — 열 번째에서 멈춘다 */
export function chainPitch(chain: number): number {
  const step = Math.min(SCALE.length, chain) - 1,
    semitones = SCALE[step < 0 ? 0 : step];
  return 0.8 * 2 ** (semitones / 12);
}

/** centre 둘레로 ±spread 만큼 흩어진 높이 */
export function vary(centre: number, spread: number): number {
  const off = (Math.random() * 2 - 1) * spread;
  return centre + off;
}

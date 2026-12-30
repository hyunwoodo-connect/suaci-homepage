/** 0 이상 1 미만의 수를 내는 것(Math.random 자리에 끼운다) */
export type Rng = () => number;

/** 씨앗이 같으면 같은 수열을 내는 난수(mulberry32) — 테스트가 같은 판을 다시 만들 수 있게 */
export function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 목록에서 하나 */
export function pick<T>(list: readonly T[], rng: Rng): T {
  const scaled = rng() * list.length,
    index = Math.floor(scaled);
  return list[index];
}

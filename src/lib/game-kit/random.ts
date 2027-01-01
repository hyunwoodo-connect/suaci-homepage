/** 0 이상 1 미만의 난수를 내는 것 */
export type Rng = () => number;

/** 씨앗이 같으면 늘 같은 차례로 나오는 0..1 — 같은 씨앗의 판은 같은 판이다(테스트가 판을 되풀이한다) */
export function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 차례를 섞은 새 목록 */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let last = out.length - 1; last > 0; last -= 1) {
    const roll = rng() * (last + 1),
      pick = Math.floor(roll);
    [out[last], out[pick]] = [out[pick], out[last]];
  }
  return out;
}

/** 목록에서 하나 */
export function pick<T>(items: readonly T[], rng: Rng): T {
  const roll = rng() * items.length,
    at = Math.floor(roll);
  return items[at];
}

// 씨앗 하나로 늘 같은 수열을 내는 난수(mulberry32). 판의 모양을 씨앗으로 되풀이할 수 있어야 판정을 테스트로 박을 수 있다

/** 씨앗에서 0..1 난수를 내는 함수를 만든다 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

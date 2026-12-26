/** 씨앗이 같으면 늘 같은 차례로 나오는 0..1 — 같은 씨앗의 판은 같은 길을 놓는다(테스트가 판을 되풀이한다) */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 양말의 무늬. 두 색으로만 그리므로 무늬는 색과 모양으로 갈린다.
// 대부분은 멀리서도 갈리고, 두 쌍(주황 빗금과 주황 발끝, 파란 점과 파란 고리)은 색이 같아 닮았다 — 뒤쪽 판의 가짜 발끝이 된다

/** 멀리서도 갈리는 무늬 */
export const PLAIN_KINDS = ["solid", "stripes", "dots", "check", "tips", "lines", "cuff"] as const;
/** 서로 닮은 것이 섞인 무늬 */
export const TWIN_KINDS = ["slash", "backslash", "specks", "rings", "zigzag"] as const;
/** 그 밖의 또렷한 무늬 */
export const LATE_KINDS = ["half", "plus", "waves", "argyle", "heel"] as const;

/** 양말 무늬 하나 */
export type SockKind =
  (typeof PLAIN_KINDS)[number] | (typeof TWIN_KINDS)[number] | (typeof LATE_KINDS)[number];

/** 깨려면 서랍에 넣을 켤레의 수 */
export const GOAL = 12;

/** 두 색이 같고 무늬만 다른 쌍 — 뒤쪽 판에서 가짜 발끝으로 섞여 눈을 한 번 더 쓰게 한다 */
export const TWINS: Partial<Record<SockKind, SockKind>> = {
  slash: "tips",
  tips: "slash",
  specks: "rings",
  rings: "specks",
};

/** 이 게임에 나오는 무늬. 왼빗금은 뺀다 — 발끝은 이리저리 돌아가 있어 오른빗금과 가릴 수 없다 */
export const ALL_KINDS: readonly SockKind[] = [
  ...PLAIN_KINDS,
  ...TWIN_KINDS.filter((kind) => kind !== "backslash"),
  ...LATE_KINDS,
];

/** 0 이상 1 미만의 난수를 내는 함수 */
export type Rng = () => number;

/** 씨앗으로 고정한 난수(시험과 다시 보기에 쓴다) */
export function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 섞은 사본 */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let k = out.length - 1; k > 0; k -= 1) {
    const roll = rng() * (k + 1),
      pick = Math.floor(roll);
    [out[k], out[pick]] = [out[pick], out[k]];
  }
  return out;
}

/** 0 이상 count 미만의 정수 하나 */
export function pickIndex(count: number, rng: Rng): number {
  const roll = rng() * count;
  return Math.floor(roll);
}

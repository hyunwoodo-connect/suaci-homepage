// 양말의 무늬. 두 색으로만 그리므로 무늬는 모양으로 갈린다.
// 앞의 일곱은 멀리서도 갈리는 무늬, 다음 다섯은 일부러 닮게 둔 무늬(빗금 둘, 점 둘)다 — 셋째 빨래에서 눈을 한 번 더 쓰게 한다.
// 마지막 다섯은 다시 또렷한 무늬다 — 넷째 빨래는 고양이가 자리를 바꿔서 어렵지, 무늬가 헷갈려서 어려운 게 아니다

/** 멀리서도 갈리는 무늬 — 첫 빨래와 둘째 빨래에 나눠 든다 */
export const PLAIN_KINDS = ["solid", "stripes", "dots", "check", "tips", "lines", "cuff"] as const;
/** 서로 닮은 무늬 — 셋째 빨래에만 든다 */
export const TWIN_KINDS = ["slash", "backslash", "specks", "rings", "zigzag"] as const;
/** 마지막 빨래의 무늬 */
export const LATE_KINDS = ["half", "plus", "waves", "argyle", "heel"] as const;

/** 양말 무늬 하나 */
export type SockKind =
  (typeof PLAIN_KINDS)[number] | (typeof TWIN_KINDS)[number] | (typeof LATE_KINDS)[number];

/** 빨래 한 통: 켤레의 수와, 한 번에 새 무늬 둘이 나오는 판의 수(많을수록 외울 것이 는다) */
export interface LoadShape {
  pairs: number;
  doubles: number;
}

/** 빨래 네 통의 모양 — 3·4·5·5 켤레로 늘고, 뒤의 두 통은 외울 것도 는다. 첫 통의 한 켤레는 거저 맞는 첫 두 장이다 */
export const LOAD_SHAPES: readonly LoadShape[] = [
  { pairs: 3, doubles: 1 },
  { pairs: 4, doubles: 1 },
  { pairs: 5, doubles: 2 },
  { pairs: 5, doubles: 2 },
];

/** 깨려면 서랍에 넣을 켤레의 수 */
export const GOAL = PLAIN_KINDS.length + TWIN_KINDS.length + LATE_KINDS.length;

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

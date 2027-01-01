// 양말의 무늬. 대부분은 색만 봐도 갈리고, 네 쌍은 두 색이 같아 무늬의 모양을 봐야 갈린다 — 더미가 촘촘해지면 이 닮은 쌍이 눈을 한 번 더 쓰게 한다

/** 색만 봐도 갈리는 무늬 */
export const PLAIN_KINDS = [
  "solid",
  "tips",
  "lines",
  "cuff",
  "slash",
  "half",
  "waves",
  "heel",
] as const;
/** 발에 신겨 있어도 알아볼 수 있는 무늬(온몸에 무늬가 깔린 것) */
export const FOOT_KINDS = ["solid", "lines", "slash", "waves"] as const;
/** 두 색이 같고 무늬만 다른 쌍들 */
export const TWIN_SETS = [
  ["specks", "rings"],
  ["dots", "plus"],
  ["stripes", "zigzag"],
  ["check", "argyle"],
] as const;

/** 양말 무늬 하나 */
export type SockKind = (typeof PLAIN_KINDS)[number] | (typeof TWIN_SETS)[number][number];

/** 깨려면 서랍에 넣을 켤레의 수 */
export const GOAL = 12;

/** 그 무늬와 닮은 무늬(없으면 undefined) */
export function twinOf(kind: SockKind): SockKind | undefined {
  for (const [one, other] of TWIN_SETS) {
    if (kind === one) return other;
    if (kind === other) return one;
  }
  return undefined;
}

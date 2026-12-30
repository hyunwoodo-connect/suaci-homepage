import type { Rng } from "@/lib/game-kit/random";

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

/** 0 이상 count 미만의 정수 하나 */
export function pickIndex(count: number, rng: Rng): number {
  const roll = rng() * count;
  return Math.floor(roll);
}

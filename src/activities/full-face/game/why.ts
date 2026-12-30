import { say } from "@/lib/game-words";

import type { Flaw } from "./grade";
import type { ProductId } from "./products";

// 끝 카드의 한마디: 가장 아쉬운 가지를 품목과 까닭으로 짧게 적는다("왼쪽 블러셔: 번졌어요")

/** 좌우로 나눠 바르는 것들 */
const PAIRED: readonly ProductId[] = [
  "conceal",
  "brow",
  "eye",
  "glitter",
  "liner",
  "lash",
  "cheek",
  "contour",
];
const SIDES = [
  say({ ko: "왼쪽 {name}", en: "Left {name}", ja: "左の{name}" }),
  say({ ko: "오른쪽 {name}", en: "Right {name}", ja: "右の{name}" }),
] as const;

/** 흠잡을 데 없을 때의 한마디 */
export const NO_FLAW = "PERFECT!";
/** 손도 못 댔을 때 */
export const NOT_DONE = say({ ko: "못 발랐어요", en: "not applied", ja: "ぬれなかった" });

/** 그 제품에서 가장 아쉬웠던 것을 한마디로 */
export function whyOf(id: ProductId, name: string, flaw: Flaw): string {
  if (!flaw) return NO_FLAW;
  if (flaw.kind === "tone") return `${name}: ${TONE}`;
  const side = flaw.kind === "spill" ? flaw.at.side : flaw.part.side,
    who = PAIRED.includes(id) ? SIDES[side].replace("{name}", name) : name;
  return `${who}: ${flaw.kind === "spill" ? SPILLED : THIN}`;
}

/* ─── 내부 ─────────────────────────── */

const TONE = say({
    ko: "주문한 색이 아니에요",
    en: "not the color they asked for",
    ja: "頼まれた色と違う",
  }),
  SPILLED = say({ ko: "밖으로 번졌어요", en: "smudged outside", ja: "はみ出した" }),
  THIN = say({ ko: "덜 발랐어요", en: "needs more", ja: "ぬり足りない" });

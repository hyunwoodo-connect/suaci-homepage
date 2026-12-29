import type { Flaw, Part, SpillSpot } from "./grade";
import type { ProductId } from "./products";

// 끝 카드의 한마디: 가장 아쉬운 가지를 품목과 자리로 말한다("왼쪽 눈썹 바깥이 비었어요")

/** 제품마다: 부르는 이름, 올라가는 자리의 이름, 좌우로 나눠 부르나 */
const WORDS: Readonly<Record<ProductId, { name: string; place: string; isPaired: boolean }>> = {
  base: { name: "쿠션", place: "얼굴", isPaired: false },
  conceal: { name: "컨실러", place: "눈 밑", isPaired: true },
  brow: { name: "눈썹", place: "눈썹", isPaired: true },
  eye: { name: "섀도", place: "눈두덩", isPaired: true },
  glitter: { name: "글리터", place: "눈두덩", isPaired: true },
  liner: { name: "아이라인", place: "아이라인", isPaired: true },
  lash: { name: "마스카라", place: "속눈썹", isPaired: true },
  cheek: { name: "블러셔", place: "볼", isPaired: true },
  contour: { name: "쉐딩", place: "턱선", isPaired: true },
  high: { name: "하이라이터", place: "콧대", isPaired: false },
  tint: { name: "틴트", place: "입술", isPaired: false },
  stick: { name: "립스틱", place: "입술", isPaired: false },
  gloss: { name: "글로스", place: "입술", isPaired: false },
};
/** 눈 위에 올리는 것들: 아래로 삐져나가면 눈동자 쪽이다 */
const ON_EYE: readonly ProductId[] = ["eye", "glitter", "liner", "lash"];
const SIDES = ["왼쪽", "오른쪽"] as const;
const SPILLS: Readonly<Record<SpillSpot["where"], string>> = {
  above: "위로 삐져나갔어요",
  below: "아래로 삐져나갔어요",
  inner: "안쪽으로 번졌어요",
  outer: "바깥으로 번졌어요",
};

/** 흠잡을 데 없을 때의 한마디 */
export const NO_FLAW = "흠잡을 데가 없어요";

/** 그 제품에서 가장 아쉬웠던 것을 한마디로 */
export function whyOf(id: ProductId, flaw: Flaw): string {
  if (!flaw) return NO_FLAW;
  const { name, place, isPaired } = WORDS[id];
  if (flaw.kind === "tone") return `${withSubject(name)} 주문한 색이 아니에요`;
  if (flaw.kind === "spill") {
    const { side, where } = flaw.at,
      who = isPaired ? `${SIDES[side]} ${name}` : name;
    if (where === "below" && ON_EYE.includes(id))
      return `${withSubject(who)} 눈동자 쪽으로 내려왔어요`;
    if (where === "below" && id === "conceal") return `${withSubject(who)} 볼까지 내려왔어요`;
    return `${withSubject(who)} ${SPILLS[where]}`;
  }
  const spot = spotOf(flaw.part, place, isPaired);
  return `${withSubject(spot)} 비었어요`;
}

/* ─── 내부 ─────────────────────────── */

// 조각이 어디인가: "왼쪽 눈썹 바깥", "콧대 아래", "입술 왼쪽 위"
function spotOf(part: Part, place: string, isPaired: boolean): string {
  const side = SIDES[part.side],
    last = part.columns - 1,
    level = part.rows === 2 ? (part.row === 0 ? " 위" : " 아래") : "";
  // 세로로 긴 자리는 긴 쪽이 위아래다
  if (part.isTall) {
    const along = part.column === 0 ? "위" : part.column === last ? "아래" : "가운데";
    return isPaired ? `${side} ${place} ${along}` : `${place} ${along}`;
  }
  if (!isPaired) return `${place} ${side}${level}`;
  // 얼굴 한가운데 쪽이 안쪽이다
  const outer = part.side === 0 ? 0 : last,
    inner = part.side === 0 ? last : 0,
    along = part.column === outer ? "바깥" : part.column === inner ? "안쪽" : "가운데";
  return `${side} ${place} ${along}${level}`;
}

// 받침에 따라 '이'·'가'를 붙인다
function withSubject(word: string): string {
  const last = word.length - 1,
    code = word.charCodeAt(last) - 0xac00,
    hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? "이" : "가"}`;
}

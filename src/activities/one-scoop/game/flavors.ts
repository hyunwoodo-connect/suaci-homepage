// 맛: 파스텔 아이스크림 가게의 여덟 가지. 바탕색·패인 자리의 진한 색·위에 얹는 것

/** 위에 얹는 것 */
export type Topping = "sprinkles" | "chips" | "cookie" | "berries" | "none";

/** 맛 하나 */
export interface Flavor {
  base: string;
  /** 패인 자리·그늘 — 바탕보다 진하고 맑다(빛이 스며 보이게) */
  deep: string;
  topping: Topping;
  /** 얹는 것의 색 */
  bits: readonly string[];
  /** 흘러내리는 시럽(없으면 null) */
  syrup: string | null;
}

/** 쌓이는 차례로 돌아간다 — 이웃한 맛은 색이 멀다 */
export const FLAVORS: readonly Flavor[] = [
  {
    base: "#f79ab4",
    deep: "#dc4f7c",
    topping: "berries",
    bits: ["#d43a63", "#b92c55"],
    syrup: null,
  },
  { base: "#a8e4cc", deep: "#4fb898", topping: "chips", bits: ["#5a3527"], syrup: null },
  {
    base: "#fff0cd",
    deep: "#eabf77",
    topping: "sprinkles",
    bits: ["#f0628c", "#5cc7a6", "#7f78d8", "#ffb03a"],
    syrup: null,
  },
  { base: "#9c92e2", deep: "#5a4cb4", topping: "none", bits: [], syrup: "#54309a" },
  { base: "#ffc35c", deep: "#ef8a26", topping: "berries", bits: ["#ff8f2e"], syrup: null },
  {
    base: "#f8f1ea",
    deep: "#cdb9ae",
    topping: "cookie",
    bits: ["#4a322b", "#6b4738"],
    syrup: null,
  },
  { base: "#f7728a", deep: "#c62f55", topping: "none", bits: [], syrup: "#fff3e0" },
  {
    base: "#9a6547",
    deep: "#5b3223",
    topping: "sprinkles",
    bits: ["#fff0cd", "#f79ab4", "#a8e4cc"],
    syrup: null,
  },
  { base: "#ffd9e2", deep: "#ee8fab", topping: "none", bits: [], syrup: "#d92f59" },
];

/** 첫 스쿱의 맛 — 분홍 벽 앞에서도 또렷한 민트 */
const FIRST_FLAVOR = 1;

/** id 번째로 뜬 스쿱(1부터)의 맛이 FLAVORS 의 몇 번째인가 */
export function flavorAt(id: number): number {
  return (id - 1 + FIRST_FLAVOR) % FLAVORS.length;
}

/** 콘에 두른 색·비둘기 부리 같은 작은 강조 */
export const CORAL = "#ff7a6b";
/** 체리 */
export const CHERRY = "#d9173c";

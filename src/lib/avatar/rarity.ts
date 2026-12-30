import type { AvatarLook } from "./outfit";

// 옷의 등급. 옷장·가게·박스·랭킹이 이 표 하나를 본다. 표에 없는 것은 기본이다.
// 등급은 보이는 것만 정한다 — 무엇이 잠겼는지, 얼마나 드물게 나오는지, 값이 얼마인지는 서버의 것이다

/** 흔한 것부터 */
export const RARITIES = ["basic", "rare", "epic", "legend"] as const;

/** 등급 하나 */
export type Rarity = (typeof RARITIES)[number];

const TABLE: Readonly<Record<string, Rarity>> = {
  // ---- 전설: 멀리서도 티가 난다(걸치면 몸 둘레에 별가루가 돈다) ----
  angel_wings: "legend",
  hair_holo: "legend",
  star_whale: "legend",
  gumiho: "legend",
  winged_crown: "legend",
  aurora: "legend",
  // ---- 에픽: 실루엣이 바뀐다 ----
  butterfly: "epic",
  hair_twin: "epic",
  baby_dragon: "epic",
  unicorn: "epic",
  ray_board: "epic",
  crown: "epic",
  galaxy: "epic",
  // ---- 레어: 게임마다 하나씩 나오는 무늬와 소품 ----
  hair_buns: "rare",
  ribbon: "rare",
  bunny_mask: "rare",
  nose_glasses: "rare",
  moon_jelly: "rare",
  calendar: "rare",
  moon: "rare",
  ice_cream: "rare",
  lime_slice: "rare",
  sticky: "rare",
  coin: "rare",
  paper_ball: "rare",
  bubble: "rare",
  chat: "rare",
  recycle: "rare",
  campfire: "rare",
  paper_plane: "rare",
  yarn: "rare",
};

/** 등급마다의 칸 바탕(그림 뒤) — 색으로 먼저 읽힌다. 전설은 무지갯빛이다 */
export const RARITY_BACKDROP: Readonly<Record<Rarity, string>> = {
  basic: "#ffffff",
  rare: "linear-gradient(160deg,#dff4ff,#a9dcff)",
  epic: "linear-gradient(160deg,#f3dcff,#d2a6ff)",
  legend: "linear-gradient(130deg,#fff3b8,#ffc9e6 34%,#cfc4ff 66%,#b5f3e4)",
};

/** 옷 하나의 등급 */
export function rarityOf(item: string): Rarity {
  return TABLE[item] ?? "basic";
}

/** 드문 것부터 늘어놓을 때 견주는 값(클수록 드물다) */
export function rarityRank(item: string): number {
  const rarity = rarityOf(item);
  return RARITIES.indexOf(rarity);
}

/** 차림에서 자랑할 것: 에픽 이상을 드문 것부터. 서버가 준 남의 차림(칸 이름 → 고른 것)도 받는다 */
export function showpieces(
  look: Readonly<AvatarLook> | Readonly<Record<string, string>>,
): string[] {
  const items = Object.values(look),
    worn = new Set(items);
  const fancy = [...worn].filter((item) => rarityRank(item) >= RARITIES.indexOf("epic"));
  return fancy.sort((a, b) => rarityRank(b) - rarityRank(a));
}

/** 전설을 하나라도 걸쳤나 */
export function wearsLegend(look: Readonly<AvatarLook>): boolean {
  return Object.values(look).some((item) => rarityOf(item) === "legend");
}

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
  suit_astro: "legend",
  suit_cloud: "legend",
  // ---- 에픽: 실루엣이 바뀐다 ----
  butterfly: "epic",
  hair_twin: "epic",
  baby_dragon: "epic",
  unicorn: "epic",
  ray_board: "epic",
  crown: "epic",
  galaxy: "epic",
  moon_cape: "epic",
  moon_ring: "epic",
  tutu: "epic",
  cloud_ring: "epic",
  pet_turtle: "epic",
  pet_sheep: "epic",
  suit_camper: "epic",
  suit_scoop: "epic",
  suit_pajama: "epic",
  helmet_astro: "epic",
  jetpack: "epic",
  // ---- 레어: 게임마다 하나씩 나오는 무늬와 소품 ----
  suit_aloha: "rare",
  suit_robe: "rare",
  hair_pony: "rare",
  towel_turban: "rare",
  face_pack: "rare",
  pet_duck: "rare",
  beanie: "rare",
  camp_pack: "rare",
  lantern: "rare",
  nightcap: "rare",
  sun_hat: "rare",
  cupcake_hat: "rare",
  duck_ring: "rare",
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
  window: "rare",
  melody: "rare",
  metro: "rare",
  hoops: "rare",
  leaf: "rare",
  snack: "rare",
  shell: "rare",
  nordic: "rare",
  jump_rope: "rare",
  plush: "rare",
  golf: "rare",
};

// 칸 가운데는 하얗게 비운다 — 그 위에 얹은 옷 그림이 제 색으로 보이고 등급 색은 가장자리에서 빛난다
const GLOW = "radial-gradient(circle,#fff 46%,#ffffff00 76%)";

/** 등급마다의 칸 바탕(그림 뒤) — 색으로 먼저 읽힌다. 전설은 무지갯빛이다 */
export const RARITY_BACKDROP: Readonly<Record<Rarity, string>> = {
  basic: "#ffffff",
  rare: `${GLOW},linear-gradient(160deg,#c4eaff,#7cc8ff)`,
  epic: `${GLOW},linear-gradient(160deg,#e6bdff,#b678ff)`,
  legend: `${GLOW},linear-gradient(130deg,#ffe36b,#ff9fd3 34%,#a996ff 66%,#76ecd0)`,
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

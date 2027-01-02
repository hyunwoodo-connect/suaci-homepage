import type { Words } from "@/lib/game-words";

import type { BodyId, PartFit, PartSlot } from "./parts";
import type { Rarity } from "./rarity";

// 아바타 아이템의 유일한 표. 종류·몸·등급·이름·섬의 한 벌·나오는 게임·맞춤 숫자를 여기 한 번만 적고,
// 부품(parts)·무늬(outfit)·등급(rarity)·이름(closet-labels)·한 벌(sets)·에셋 키(asset-keys)는 여기서 뽑는다.
// id 는 기기와 서버에 저장돼 있다 — 이미 있는 id 는 바꾸지 않는다. 종류는 id 가 아니라 kind 가 말하고, 새 id 만 <종류>_<이름> 으로 짓는다.
// 무엇이 잠겼는지, 값과 확률, 누가 가졌는지는 서버의 것이라 여기 적지 않는다

/** 한 벌이 사는 섬의 이름. 모으기 쉬운 것부터 */
export const ISLE_IDS = [
  "holiday",
  "spa",
  "camp",
  "candy",
  "moonlight",
  "orbit",
  "cloudtop",
] as const;

/** 섬 하나 */
export type IsleId = (typeof ISLE_IDS)[number];

/**
 * 그 아이템만 다르게 그리거나 입는 까닭:
 * pearl — 무지갯빛이 흐른다(진주빛 바탕이라 그대로 두면 하얗게 날아간다)
 * glow — 스스로 밝다(구름 — 그늘에서 잿빛으로 가라앉지 않게)
 * cape — 몸을 감싸 내려온다(허리의 고리가 뚫고 나와 함께 걸치지 않는다)
 * shimmer — 빛이 흐르는 옷감(outfit-shader 의 uTopFx·uBotFx)
 */
type ItemTrait = "pearl" | "glow" | "cape" | "shimmer";

interface ItemFacts {
  rarity: Rarity;
  name: Words;
  /** 이것이 나오는 게임의 activityId. 코드로 아는 것만 적는다 — 실제로 어디서 나오는지는 서버의 기록이 정한다 */
  game?: string;
  trait?: ItemTrait;
}

/** 칸마다의 맞춤 숫자(뜻은 parts.ts 의 PartFit) */
type FitOf<S extends PartSlot> = Omit<Extract<PartFit, { slot: S }>, "slot" | "body">;

/** 겉몸을 통째로 바꾸는 의상은 맞출 숫자가 없다 */
type FittedSlot = Exclude<PartSlot, "suit">;

/** 뼈에 끼우는 아이템. kind 가 끼우는 칸이다 */
export type PartItem = ItemFacts & {
  /** 한 몸만 입는 것의 주인(없으면 두 몸이 다 입는다) */
  body?: BodyId;
  /** 이 아이템이 드는 섬의 한 벌(섬마다 한 칸에 하나) */
  isle?: IsleId;
} & ({ kind: "suit" } | { [S in FittedSlot]: { kind: S; fit: FitOf<S> } }[FittedSlot]);

/** 아이템 하나 */
export type Item = PartItem | (ItemFacts & { kind: "print" });

/** 아이템 모두(id → 아이템). 적은 차례가 옷장 칸의 차례다 */
export const ITEMS: Readonly<Record<string, Item>> = {
  // ---- 부품: 뼈에 끼운다 ----
  hair_bob: {
    kind: "hair",
    body: "a",
    rarity: "basic",
    name: { ko: "단발", en: "bob", ja: "ボブ" },
    fit: { w: 1.16, top: 0.04 },
  },
  scarf: {
    kind: "hair",
    body: "a",
    rarity: "basic",
    name: { ko: "스카프", en: "head scarf", ja: "スカーフ" },
    fit: { w: 1.19, top: 0.56, f: -0.06 },
  },
  glass_heart: {
    kind: "face",
    rarity: "basic",
    name: { ko: "하트 선글라스", en: "heart sunglasses", ja: "ハートサングラス" },
    isle: "candy",
    game: "walkies",
    fit: { w: 0.9, y: -0.2, f: 0.1 },
  },
  sunglass: {
    kind: "face",
    rarity: "basic",
    name: { ko: "선글라스", en: "sunglasses", ja: "サングラス" },
    isle: "holiday",
    fit: { w: 0.84, y: -0.2, f: 0.13 },
  },
  earring: {
    kind: "ear",
    rarity: "basic",
    name: { ko: "귀걸이", en: "earrings", ja: "イヤリング" },
    fit: { h: 0.46, y: -0.14 },
  },
  bouquet: {
    kind: "hand",
    rarity: "basic",
    name: { ko: "꽃다발", en: "bouquet", ja: "ブーケ" },
    game: "clock-out",
    fit: { bone: "RightHand", size: 0.27 },
  },
  bag: {
    kind: "hand",
    rarity: "basic",
    name: { ko: "가방", en: "bag", ja: "バッグ" },
    fit: { bone: "LeftHand", size: 0.27, hang: true },
  },
  board: {
    kind: "board",
    rarity: "basic",
    name: { ko: "스케이트보드", en: "skateboard", ja: "スケートボード" },
    isle: "holiday",
    game: "teum",
    fit: { len: 0.82 },
  },
  hair_buns: {
    kind: "hair",
    body: "a",
    rarity: "rare",
    name: { ko: "만두 머리", en: "space buns", ja: "おだんごヘア" },
    fit: { w: 1.4, top: 0.2 },
  },
  hair_twin: {
    kind: "hair",
    body: "a",
    rarity: "epic",
    name: { ko: "양 갈래", en: "twin tails", ja: "ツインテール" },
    fit: { w: 1.85, top: 0.24 },
  },
  hair_holo: {
    kind: "hair",
    body: "a",
    rarity: "legend",
    name: { ko: "홀로그램 긴 머리", en: "hologram long hair", ja: "ホログラムロング" },
    isle: "moonlight",
    fit: { w: 1.3, top: 0.05 },
  },
  nose_glasses: {
    kind: "face",
    rarity: "rare",
    name: { ko: "콧수염 안경", en: "moustache glasses", ja: "ひげメガネ" },
    fit: { w: 0.84, y: -0.36, f: 0.18 },
  },
  bunny_mask: {
    kind: "face",
    rarity: "rare",
    name: { ko: "토끼 가면", en: "bunny mask", ja: "うさぎのお面" },
    fit: { w: 1, y: 0.12, f: 0.24 },
  },
  ribbon: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "리본", en: "ribbon", ja: "リボン" },
    fit: { w: 0.78, sink: 0.26 },
  },
  crown: {
    kind: "hat",
    rarity: "epic",
    name: { ko: "왕관", en: "crown", ja: "王冠" },
    fit: { w: 0.6, sink: 0.06 },
  },
  winged_crown: {
    kind: "hat",
    rarity: "legend",
    name: { ko: "날개 왕관", en: "winged crown", ja: "羽の王冠" },
    isle: "cloudtop",
    fit: { w: 1.25, sink: 0.08 },
  },
  butterfly: {
    kind: "back",
    rarity: "epic",
    name: { ko: "나비 날개", en: "butterfly wings", ja: "蝶の羽" },
    isle: "candy",
    fit: { w: 0.95, y: 0.52 },
  },
  angel_wings: {
    kind: "back",
    rarity: "legend",
    name: { ko: "천사 날개", en: "angel wings", ja: "天使の羽" },
    isle: "cloudtop",
    trait: "pearl",
    fit: { w: 1.25, y: 0.53, isTwoFaced: true },
  },
  ray_board: {
    kind: "board",
    rarity: "epic",
    name: { ko: "가오리 보드", en: "manta ray board", ja: "エイのボード" },
    isle: "orbit",
    fit: { len: 0.9 },
  },
  unicorn: {
    kind: "pet",
    rarity: "epic",
    name: { ko: "유니콘", en: "unicorn", ja: "ユニコーン" },
    isle: "candy",
    fit: { size: 0.34 },
  },
  moon_jelly: {
    kind: "pet",
    rarity: "rare",
    name: { ko: "해파리", en: "moon jelly", ja: "クラゲ" },
    isle: "orbit",
    fit: { size: 0.32 },
  },
  star_whale: {
    kind: "pet",
    rarity: "legend",
    name: { ko: "은하수 고래", en: "galaxy whale", ja: "銀河クジラ" },
    isle: "moonlight",
    fit: { size: 0.42 },
  },
  gumiho: {
    kind: "pet",
    rarity: "legend",
    name: { ko: "구미호", en: "nine-tailed fox", ja: "九尾のきつね" },
    isle: "camp",
    fit: { size: 0.38 },
  },
  baby_dragon: {
    kind: "pet",
    rarity: "epic",
    name: { ko: "꼬마 용", en: "baby dragon", ja: "ちびドラゴン" },
    fit: { size: 0.4 },
  },
  hair_crop: {
    kind: "hair",
    body: "b",
    rarity: "basic",
    name: { ko: "댄디컷", en: "crop", ja: "ショート" },
    fit: { w: 1.18, top: 0.25 },
  },
  hair_perm: {
    kind: "hair",
    body: "b",
    rarity: "basic",
    name: { ko: "뽀글머리", en: "perm", ja: "パーマ" },
    fit: { w: 1.26, top: 0.17, f: -0.09 },
  },
  hair_wolf: {
    kind: "hair",
    body: "b",
    rarity: "rare",
    name: { ko: "울프컷", en: "wolf cut", ja: "ウルフカット" },
    fit: { w: 1.22, top: 0.2 },
  },
  hair_lime: {
    kind: "hair",
    body: "b",
    rarity: "epic",
    name: { ko: "라임 머리", en: "lime spikes", ja: "ライムヘア" },
    fit: { w: 1.2, top: 0.55 },
  },
  hair_flame: {
    kind: "hair",
    body: "b",
    rarity: "legend",
    name: { ko: "별불꽃 머리", en: "star flame", ja: "星の炎ヘア" },
    fit: { w: 1.2, top: 0.54 },
  },
  hair_pony: {
    kind: "hair",
    body: "a",
    rarity: "rare",
    name: { ko: "포니테일", en: "ponytail", ja: "ポニーテール" },
    fit: { w: 1.24, top: 0.42, f: -0.42 },
  },
  suit_aloha: {
    kind: "suit",
    rarity: "rare",
    name: { ko: "알로하", en: "aloha", ja: "アロハ" },
    isle: "holiday",
  },
  suit_robe: {
    kind: "suit",
    rarity: "rare",
    name: { ko: "목욕 가운", en: "bathrobe", ja: "バスローブ" },
    isle: "spa",
  },
  suit_camper: {
    kind: "suit",
    rarity: "epic",
    name: { ko: "캠핑룩", en: "camper", ja: "キャンパー" },
    isle: "camp",
  },
  suit_scoop: {
    kind: "suit",
    rarity: "epic",
    name: { ko: "아이스크림 멜빵", en: "scoop overalls", ja: "アイスのオーバーオール" },
    isle: "candy",
  },
  suit_pajama: {
    kind: "suit",
    rarity: "epic",
    name: { ko: "별 잠옷", en: "star pajamas", ja: "星のパジャマ" },
    isle: "moonlight",
  },
  suit_astro: {
    kind: "suit",
    rarity: "legend",
    name: { ko: "우주복", en: "space suit", ja: "宇宙服" },
    isle: "orbit",
  },
  suit_cloud: {
    kind: "suit",
    rarity: "legend",
    name: { ko: "구름 정장", en: "cloud suit", ja: "雲のスーツ" },
    isle: "cloudtop",
  },
  towel_turban: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "수건 터번", en: "towel wrap", ja: "タオルターバン" },
    isle: "spa",
    fit: { w: 1.14, sink: 0.42 },
  },
  beanie: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "비니", en: "beanie", ja: "ビーニー" },
    isle: "camp",
    fit: { w: 1.12, sink: 0.42 },
  },
  helmet_astro: {
    kind: "hat",
    rarity: "epic",
    name: { ko: "우주 헬멧", en: "space helmet", ja: "宇宙ヘルメット" },
    isle: "orbit",
    fit: { w: 1.6, sink: 1.46, isClosed: true },
  },
  face_pack: {
    kind: "face",
    rarity: "rare",
    name: { ko: "마스크팩", en: "sheet mask", ja: "フェイスパック" },
    isle: "spa",
    fit: { w: 0.74, y: -0.27, f: 0.1 },
  },
  camp_pack: {
    kind: "back",
    rarity: "rare",
    name: { ko: "배낭", en: "backpack", ja: "リュック" },
    isle: "camp",
    fit: { w: 0.34, y: 0.48, turn: 180 },
  },
  jetpack: {
    kind: "back",
    rarity: "epic",
    name: { ko: "제트팩", en: "jetpack", ja: "ジェットパック" },
    isle: "orbit",
    fit: { w: 0.34, y: 0.5, turn: 180 },
  },
  lantern: {
    kind: "hand",
    rarity: "rare",
    name: { ko: "랜턴", en: "lantern", ja: "ランタン" },
    isle: "camp",
    fit: { bone: "RightHand", size: 0.27, hang: true },
  },
  pet_duck: {
    kind: "pet",
    rarity: "rare",
    name: { ko: "꽥꽥이", en: "quack", ja: "ガーコ" },
    isle: "spa",
    fit: { size: 0.34 },
  },
  nightcap: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "별 잠옷 모자", en: "starry nightcap", ja: "星のナイトキャップ" },
    isle: "moonlight",
    fit: { w: 1.2, sink: 0.42 },
  },
  sun_hat: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "밀짚모자", en: "straw hat", ja: "麦わらぼうし" },
    isle: "holiday",
    fit: { w: 1.75, sink: 0.4 },
  },
  cupcake_hat: {
    kind: "hat",
    rarity: "rare",
    name: { ko: "컵케이크 모자", en: "cupcake hat", ja: "カップケーキ帽" },
    isle: "candy",
    fit: { w: 1.05, sink: 0.24 },
  },
  moon_cape: {
    kind: "back",
    rarity: "epic",
    name: { ko: "달밤 망토", en: "moon cape", ja: "月夜のマント" },
    trait: "cape",
    fit: { w: 0.78, y: 0.36, thin: 0.4 },
  },
  moon_ring: {
    kind: "waist",
    rarity: "epic",
    name: { ko: "별 튜브", en: "star float", ja: "星のうきわ" },
    isle: "moonlight",
    fit: { w: 0.6, y: -0.05 },
  },
  tutu: {
    kind: "waist",
    body: "a",
    rarity: "epic",
    name: { ko: "튀튀", en: "tutu", ja: "チュチュ" },
    fit: { w: 0.74, y: 0 },
  },
  duck_ring: {
    kind: "waist",
    rarity: "rare",
    name: { ko: "오리 튜브", en: "duck float", ja: "アヒルのうきわ" },
    isle: "spa",
    fit: { w: 0.6, y: -0.03, turn: 90 },
  },
  cloud_ring: {
    kind: "waist",
    rarity: "epic",
    name: { ko: "구름 튜브", en: "cloud float", ja: "雲のうきわ" },
    isle: "cloudtop",
    trait: "glow",
    fit: { w: 0.62, y: -0.05 },
  },
  pet_turtle: {
    kind: "pet",
    rarity: "epic",
    name: { ko: "섬 거북이", en: "island turtle", ja: "島のカメ" },
    isle: "holiday",
    fit: { size: 0.42, turn: 45 },
  },
  pet_sheep: {
    kind: "pet",
    rarity: "epic",
    name: { ko: "구름 양", en: "cloud sheep", ja: "雲のひつじ" },
    isle: "cloudtop",
    fit: { size: 0.34, turn: 90 },
  },
  // ---- 무늬: 윗옷과 아래옷에 칠한다 ----
  daisy: {
    kind: "print",
    rarity: "basic",
    name: { ko: "데이지", en: "daisy", ja: "デイジー" },
  },
  ditsy: {
    kind: "print",
    rarity: "basic",
    name: { ko: "잔꽃", en: "ditsy floral", ja: "小花柄" },
  },
  stripe: {
    kind: "print",
    rarity: "basic",
    name: { ko: "줄무늬", en: "stripes", ja: "ストライプ" },
  },
  patch: {
    kind: "print",
    rarity: "basic",
    name: { ko: "패치워크", en: "patchwork", ja: "パッチワーク" },
  },
  rose: {
    kind: "print",
    rarity: "basic",
    name: { ko: "장미", en: "roses", ja: "ローズ" },
  },
  gingham: {
    kind: "print",
    rarity: "basic",
    name: { ko: "깅엄", en: "gingham", ja: "ギンガム" },
  },
  calendar: {
    kind: "print",
    rarity: "rare",
    name: { ko: "달력", en: "calendar pages", ja: "カレンダー" },
    game: "skip-monday",
  },
  moon: {
    kind: "print",
    rarity: "rare",
    name: { ko: "달밤", en: "sleepy moons", ja: "おやすみの月" },
    game: "five-more",
  },
  ice_cream: {
    kind: "print",
    rarity: "rare",
    name: { ko: "아이스크림", en: "ice cream", ja: "アイスクリーム" },
    game: "one-scoop",
  },
  lime_slice: {
    kind: "print",
    rarity: "rare",
    name: { ko: "라임 조각", en: "lime slices", ja: "ライムスライス" },
    game: "till-lime",
  },
  sticky: {
    kind: "print",
    rarity: "rare",
    name: { ko: "포스트잇", en: "sticky notes", ja: "ふせん" },
    game: "to-do",
  },
  coin: {
    kind: "print",
    rarity: "rare",
    name: { ko: "금화", en: "gold coins", ja: "金貨" },
    game: "payday",
  },
  paper_ball: {
    kind: "print",
    rarity: "rare",
    name: { ko: "종이 뭉치", en: "paper balls", ja: "丸めた紙" },
    game: "toss-it",
  },
  bubble: {
    kind: "print",
    rarity: "rare",
    name: { ko: "뽁뽁이", en: "bubble wrap", ja: "プチプチ" },
    game: "pop-pop",
  },
  chat: {
    kind: "print",
    rarity: "rare",
    name: { ko: "말풍선", en: "speech bubbles", ja: "ふきだし" },
    game: "do-not-disturb",
  },
  recycle: {
    kind: "print",
    rarity: "rare",
    name: { ko: "빈 병", en: "bottles and cans", ja: "空きびん" },
    game: "sort-it",
  },
  campfire: {
    kind: "print",
    rarity: "rare",
    name: { ko: "모닥불", en: "campfire", ja: "たき火" },
  },
  paper_plane: {
    kind: "print",
    rarity: "rare",
    name: { ko: "종이비행기", en: "paper planes", ja: "紙ひこうき" },
    game: "day-off",
  },
  yarn: {
    kind: "print",
    rarity: "rare",
    name: { ko: "털실", en: "tangled yarn", ja: "毛糸" },
    game: "untangle",
  },
  window: {
    kind: "print",
    rarity: "rare",
    name: { ko: "밤 창문", en: "city windows", ja: "夜の窓" },
    game: "no-lift",
  },
  melody: {
    kind: "print",
    rarity: "rare",
    name: { ko: "음표", en: "music notes", ja: "音符" },
    game: "karaoke",
  },
  metro: {
    kind: "print",
    rarity: "rare",
    name: { ko: "노선도", en: "metro map", ja: "路線図" },
    game: "next-stop",
  },
  hoops: {
    kind: "print",
    rarity: "rare",
    name: { ko: "훌라후프", en: "hula hoops", ja: "フラフープ" },
    game: "hoop",
  },
  plush: {
    kind: "print",
    rarity: "rare",
    name: { ko: "곰인형", en: "plush bears", ja: "ぬいぐるみ" },
    game: "claw",
  },
  jump_rope: {
    kind: "print",
    rarity: "rare",
    name: { ko: "줄넘기", en: "jump rope", ja: "なわとび" },
    game: "skip-rope",
  },
  nordic: {
    kind: "print",
    rarity: "rare",
    name: { ko: "눈꽃 니트", en: "nordic knit", ja: "ノルディック" },
    game: "snowball",
  },
  snack: {
    kind: "print",
    rarity: "rare",
    name: { ko: "간식", en: "snacks", ja: "おやつ" },
    game: "cart-run",
  },
  golf: {
    kind: "print",
    rarity: "rare",
    name: { ko: "골프", en: "golf", ja: "ゴルフ" },
    game: "tee-off",
  },
  shell: {
    kind: "print",
    rarity: "rare",
    name: { ko: "조개", en: "seashells", ja: "貝がら" },
    game: "big-splash",
  },
  aurora: {
    kind: "print",
    rarity: "legend",
    name: { ko: "오로라", en: "aurora", ja: "オーロラ" },
    trait: "shimmer",
  },
  galaxy: {
    kind: "print",
    rarity: "epic",
    name: { ko: "은하수", en: "galaxy", ja: "銀河" },
    trait: "shimmer",
  },
};

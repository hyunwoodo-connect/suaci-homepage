import { say } from "@/lib/game-words";

import type { Rgb } from "./color";
import { blend, lighten, rgbToHex, tone } from "./color";
import type { Need } from "./grade";

// 화면에 나가는 말
const LIGHTER_TEXT = say({ ko: "밝게", en: "Lighter", ja: "明るめ" }),
  MY_SHADE_TEXT = say({ ko: "내 톤", en: "My shade", ja: "ぴったり" }),
  SOFTER_TEXT = say({ ko: "차분하게", en: "Softer", ja: "落ち着きめ" }),
  PEACH_CORRECTOR_TEXT = say({ ko: "피치 코렉터", en: "Peach corrector", ja: "ピーチコレクター" }),
  LIGHT_TEXT = say({ ko: "밝은 톤", en: "Light", ja: "明るいトーン" }),
  DEEP_TEXT = say({ ko: "어두운 톤", en: "Deep", ja: "暗いトーン" });

// 화장품. 제품마다 자기 층에 올라간다 — 같은 층에 다른 색을 덧바르면 얼굴 위에서 섞이고, 다른 층은 위에 겹친다.
// 붓의 성격(크기·한 번에 올라오는 양·모양)이 제품마다 다르다: 쿠션은 크고 얇게, 립스틱은 한 번에, 틴트는 여러 번

/** 화장이 올라가는 층(아래에서 위로 겹친다) */
export const LAYERS = [
  "base",
  "cover",
  "shade",
  "face",
  "light",
  "brow",
  "eye",
  "lip",
  "gloss",
  "glitter",
  "ink",
  "lash",
] as const;
/** 층 이름 */
export type LayerName = (typeof LAYERS)[number];

/** 바를 수 있는 자리 */
export type ZoneName = "skin" | "glow" | "brow" | "eye" | "any" | "lineZone" | "lash" | "lip";

/** 붓끝의 모양: hard 는 가장자리가 또렷한 정도(0~1), flat 은 납작한 정도, isFollowing 이면 긋는 방향으로 눕는다 */
export interface Tip {
  hard?: number;
  flat?: number;
  isFollowing?: boolean;
}

/** 고를 수 있는 색 하나 */
export interface Pigment {
  name: string;
  hex: string;
}

/** 제품 이름 */
export type ProductId =
  | "base"
  | "conceal"
  | "cheek"
  | "contour"
  | "high"
  | "brow"
  | "eye"
  | "glitter"
  | "liner"
  | "lash"
  | "tint"
  | "stick"
  | "gloss";

/** 제품 하나 */
export interface Product {
  id: ProductId;
  /** 읽어 주는 이름(화면에는 그림만 나온다) */
  name: string;
  layer: LayerName;
  zone: ZoneName;
  /** 붓의 반지름(840 너비 얼굴 기준 px) */
  radius: number;
  /** 도장 한 번에 올라오는 양(0~1) */
  flow: number;
  /** 가루처럼 흩어지는 정도(반지름의 몇 배) */
  scatter?: number;
  /** 톡 누르면 찍히는 도장 수 */
  tap?: number;
  /** 한 획이 길어질수록 옅어진다(반지름의 몇 배에서 다 빠지나) */
  fade?: number;
  /** 알갱이로 박힌다(도장마다 몇 알) */
  grains?: number;
  /** 펜: 천천히 그으면 굵고 빨리 빼면 가늘다 */
  isTapered?: boolean;
  tip?: Tip;
  pigments: readonly Pigment[];
  /** 처음 접시에 담겨 있는 색 */
  first: number;
  /** 이 제품만의 문턱(없으면 채점의 기본값): 조각을 얼마나 덮어야 발랐다고 치나 */
  need: Need;
}

/** 눈 밑에 섀도가 올라오는 양(눈두덩의 몇 배) — 멍처럼 보이지 않게 */
export const UNDER_EYE_SHARE = 0.4;

/** 깨려면 발라야 하는 제품 수(index.ts 의 goal.count 와 같다) */
export const GOAL = 7;

/** 얼굴의 피부색에 맞춘 제품 목록(쿠션·컨실러의 색은 피부에서 나온다) */
export function productsFor(skin: Rgb): readonly Product[] {
  const peach: Rgb = [246, 168, 124];
  const corrector = blend(skin, peach, 0.55),
    bright = lighten(skin, 0.22),
    brighter = lighten(skin, 0.3),
    mine = lighten(skin, 0.08),
    calm = tone(skin, [0.96, 0.94, 0.92]),
    dark = tone(skin, [0.9, 0.86, 0.82]);
  const basePigments = [
      pig(LIGHTER_TEXT, bright),
      pig(MY_SHADE_TEXT, mine),
      pig(SOFTER_TEXT, calm),
    ],
    coverPigments = [
      pig(PEACH_CORRECTOR_TEXT, corrector),
      pig(LIGHT_TEXT, brighter),
      pig(MY_SHADE_TEXT, skin),
      pig(DEEP_TEXT, dark),
    ];
  return [
    // 쿠션: 큰 퍼프로 얼굴 전체 톤을 고르게, 얇게
    {
      id: "base",
      name: say({ ko: "쿠션", en: "Cushion", ja: "クッション" }),
      layer: "base",
      zone: "skin",
      radius: 72,
      flow: 0.07,
      scatter: 0.3,
      tap: 4,
      pigments: basePigments,
      first: 1,
      need: { pass: 0.3, top: 0.6, rows: 1, columns: 2 },
    },
    // 크림: 톡톡 두드리면 잘 가려진다
    {
      id: "conceal",
      name: say({ ko: "컨실러", en: "Concealer", ja: "コンシーラー" }),
      layer: "cover",
      zone: "glow",
      radius: 32,
      flow: 0.1,
      scatter: 0.5,
      tap: 8,
      pigments: coverPigments,
      first: 2,
      // 두드리면 흩어진다 — 눈 밑 둘레로 조금 번지는 것은 봐준다. 대신 두 눈 밑을 한 줄로 이으면(콧등을 지나면) 안 된다
      need: { spare: 0.06, mess: 0.4 },
    },
    // 눈썹 펜슬: 결 방향으로 짧게 그어 채운다
    {
      id: "brow",
      name: say({ ko: "눈썹", en: "Brows", ja: "アイブロウ" }),
      layer: "brow",
      zone: "brow",
      radius: 9,
      flow: 0.1,
      tip: { flat: 0.5, isFollowing: true },
      pigments: [
        {
          name: say({ ko: "애쉬 브라운", en: "Ash brown", ja: "アッシュブラウン" }),
          hex: "#85705F",
        },
        {
          name: say({ ko: "다크 브라운", en: "Dark brown", ja: "ダークブラウン" }),
          hex: "#4E392E",
        },
        { name: say({ ko: "그레이", en: "Gray", ja: "グレー" }), hex: "#5E5753" },
        { name: say({ ko: "블랙", en: "Black", ja: "ブラック" }), hex: "#2A2220" },
      ],
      first: 1,
      need: { spare: 0.08, half: 0.5 },
    },
    // 납작한 붓: 눈두덩 모양대로 옆으로 넓게
    {
      id: "eye",
      name: say({ ko: "섀도", en: "Eyeshadow", ja: "アイシャドウ" }),
      layer: "eye",
      zone: "eye",
      radius: 23,
      flow: 0.07,
      tip: { flat: 0.75 },
      pigments: [
        { name: say({ ko: "아이보리", en: "Ivory", ja: "アイボリー" }), hex: "#F3E6D4" },
        { name: say({ ko: "샴페인", en: "Champagne", ja: "シャンパン" }), hex: "#EBCFB2" },
        { name: say({ ko: "베이지", en: "Beige", ja: "ベージュ" }), hex: "#DDB79A" },
        { name: say({ ko: "피치", en: "Peach", ja: "ピーチ" }), hex: "#F2A27E" },
        { name: say({ ko: "코랄", en: "Coral", ja: "コーラル" }), hex: "#E77E62" },
        { name: say({ ko: "핑크", en: "Pink", ja: "ピンク" }), hex: "#E79AB0" },
        { name: say({ ko: "로즈", en: "Rose", ja: "ローズ" }), hex: "#B8667A" },
        { name: say({ ko: "브라운", en: "Brown", ja: "ブラウン" }), hex: "#8C5236" },
        {
          name: say({ ko: "다크 브라운", en: "Dark brown", ja: "ダークブラウン" }),
          hex: "#4E2A1C",
        },
        { name: say({ ko: "버건디", en: "Burgundy", ja: "バーガンディ" }), hex: "#7A2E3F" },
        { name: say({ ko: "카키", en: "Khaki", ja: "カーキ" }), hex: "#6E6B3A" },
        { name: say({ ko: "네이비", en: "Navy", ja: "ネイビー" }), hex: "#2E3A6E" },
        { name: say({ ko: "라벤더", en: "Lavender", ja: "ラベンダー" }), hex: "#A58AD0" },
        { name: say({ ko: "골드", en: "Gold", ja: "ゴールド" }), hex: "#C9A04A" },
        { name: say({ ko: "블랙", en: "Black", ja: "ブラック" }), hex: "#241E20" },
      ],
      first: 7,
      // 납작한 붓이 눈두덩보다 넓다 — 곱게 발라도 조금은 넘는다
      need: { spare: 0.07, half: 0.4 },
    },
    // 펜: 또렷한 선, 빨리 빼면 가늘어진다
    {
      id: "liner",
      name: say({ ko: "아이라인", en: "Eyeliner", ja: "アイライン" }),
      layer: "ink",
      zone: "lineZone",
      radius: 3.6,
      flow: 0.65,
      tip: { hard: 1 },
      isTapered: true,
      pigments: [
        { name: say({ ko: "블랙", en: "Black", ja: "ブラック" }), hex: "#1D1614" },
        { name: say({ ko: "브라운", en: "Brown", ja: "ブラウン" }), hex: "#3A2418" },
        { name: say({ ko: "버건디", en: "Burgundy", ja: "バーガンディ" }), hex: "#5A1A2A" },
        { name: say({ ko: "네이비", en: "Navy", ja: "ネイビー" }), hex: "#1C2550" },
      ],
      first: 0,
      // 가는 선은 손이 조금만 비껴도 칸을 놓친다 — 문턱을 낮춘다. 떨리는 손이 여러 번 그어도 갇히지 않게 밖에 묻은 것도 넉넉히 봐준다(점수는 깎인다)
      need: { pass: 0.4, mess: 0.9, spare: 0.08, half: 0.9 },
    },
    // 솔: 쓸어 올릴수록 속눈썹이 짙어진다
    {
      id: "lash",
      name: say({ ko: "마스카라", en: "Mascara", ja: "マスカラ" }),
      layer: "lash",
      zone: "lash",
      radius: 20,
      flow: 0.34,
      pigments: [],
      first: 0,
      need: { spare: 0.07, mess: 0.8, half: 0.3 },
    },
    // 가루, 큰 붓: 넓고 옅게, 가루가 흩어지듯
    {
      id: "cheek",
      name: say({ ko: "블러셔", en: "Blush", ja: "チーク" }),
      layer: "face",
      zone: "skin",
      radius: 84,
      flow: 0.024,
      scatter: 0.15,
      fade: 9,
      pigments: [
        { name: say({ ko: "피치", en: "Peach", ja: "ピーチ" }), hex: "#F6A486" },
        { name: say({ ko: "핑크", en: "Pink", ja: "ピンク" }), hex: "#F28FA6" },
        { name: say({ ko: "코랄", en: "Coral", ja: "コーラル" }), hex: "#F07A6A" },
        { name: say({ ko: "로즈", en: "Rose", ja: "ローズ" }), hex: "#D9667E" },
        { name: say({ ko: "라벤더", en: "Lavender", ja: "ラベンダー" }), hex: "#C6A3E0" },
        { name: say({ ko: "브릭", en: "Brick", ja: "ブリック" }), hex: "#B8553F" },
      ],
      first: 0,
      // 붓이 볼 자리만큼 크다 — 곱게 발라도 둘레로 조금 넘는다
      need: { spare: 0.05 },
    },
    // 사선 붓: 쓸어 가는 방향으로 길쭉하게
    {
      id: "contour",
      name: say({ ko: "쉐딩", en: "Contour", ja: "シェーディング" }),
      layer: "shade",
      zone: "skin",
      radius: 52,
      flow: 0.06,
      scatter: 0.2,
      fade: 7,
      pigments: [
        { name: say({ ko: "토프", en: "Taupe", ja: "トープ" }), hex: "#C4A797" },
        { name: say({ ko: "브라운", en: "Brown", ja: "ブラウン" }), hex: "#B39480" },
        { name: say({ ko: "딥", en: "Deep", ja: "ディープ" }), hex: "#9C7B66" },
      ],
      first: 0,
      need: { top: 0.7, spare: 0.03 },
    },
    // 손끝으로 얹는 빛
    {
      id: "high",
      name: say({ ko: "하이라이터", en: "Highlighter", ja: "ハイライト" }),
      layer: "light",
      zone: "glow",
      radius: 30,
      flow: 0.06,
      tap: 2,
      pigments: [
        { name: say({ ko: "샴페인", en: "Champagne", ja: "シャンパン" }), hex: "#FFE9C4" },
        { name: say({ ko: "펄", en: "Pearl", ja: "パール" }), hex: "#FFFFFF" },
        { name: say({ ko: "핑크", en: "Pink", ja: "ピンク" }), hex: "#FFD3DE" },
        { name: say({ ko: "골드", en: "Gold", ja: "ゴールド" }), hex: "#F5D58A" },
      ],
      first: 0,
      need: {},
    },
    // 알갱이: 번지지 않고 톡톡 박힌다
    {
      id: "glitter",
      name: say({ ko: "글리터", en: "Glitter", ja: "グリッター" }),
      layer: "glitter",
      zone: "any",
      radius: 12,
      flow: 1,
      grains: 5,
      tap: 3,
      pigments: [],
      first: 0,
      need: { spare: 0.03, half: 0.45 },
    },
    // 물: 옅게 스며든다. 여러 번 덧발라야 진해진다
    {
      id: "tint",
      name: say({ ko: "틴트", en: "Lip tint", ja: "ティント" }),
      layer: "lip",
      zone: "lip",
      radius: 19,
      flow: 0.045,
      pigments: [
        { name: say({ ko: "체리", en: "Cherry", ja: "チェリー" }), hex: "#C2183A" },
        { name: say({ ko: "코랄", en: "Coral", ja: "コーラル" }), hex: "#F0603F" },
        { name: say({ ko: "로즈", en: "Rose", ja: "ローズ" }), hex: "#C8466A" },
        { name: say({ ko: "오렌지", en: "Orange", ja: "オレンジ" }), hex: "#F07A22" },
        { name: say({ ko: "플럼", en: "Plum", ja: "プラム" }), hex: "#7A2460" },
        { name: say({ ko: "레드", en: "Red", ja: "レッド" }), hex: "#D01A22" },
        { name: say({ ko: "핑크", en: "Pink", ja: "ピンク" }), hex: "#F0709A" },
      ],
      first: 0,
      need: {},
    },
    // 납작한 단면: 한 번에 색이 올라오고 가장자리가 또렷하다
    {
      id: "stick",
      name: say({ ko: "립스틱", en: "Lipstick", ja: "口紅" }),
      layer: "lip",
      zone: "lip",
      radius: 16,
      flow: 0.2,
      tip: { hard: 0.7, flat: 0.55 },
      pigments: [
        { name: say({ ko: "누드", en: "Nude", ja: "ヌード" }), hex: "#DDA08F" },
        { name: "MLBB", hex: "#BE7172" },
        { name: say({ ko: "말린 장미", en: "Dusty rose", ja: "ドライローズ" }), hex: "#B5656A" },
        {
          name: say({ ko: "코랄 브릭", en: "Coral brick", ja: "コーラルブリック" }),
          hex: "#C4573F",
        },
        { name: say({ ko: "코랄", en: "Coral", ja: "コーラル" }), hex: "#F0705A" },
        { name: say({ ko: "로즈", en: "Rose", ja: "ローズ" }), hex: "#D4506E" },
        { name: say({ ko: "레드", en: "Red", ja: "レッド" }), hex: "#C8202F" },
        { name: say({ ko: "버건디", en: "Burgundy", ja: "バーガンディ" }), hex: "#6E1A33" },
        { name: say({ ko: "브라운", en: "Brown", ja: "ブラウン" }), hex: "#7E4634" },
        { name: say({ ko: "핑크", en: "Pink", ja: "ピンク" }), hex: "#F28CA8" },
        { name: say({ ko: "플럼", en: "Plum", ja: "プラム" }), hex: "#6B2A5A" },
      ],
      first: 2,
      need: {},
    },
    // 투명한 막: 색은 그대로 두고 빛만 얹는다
    {
      id: "gloss",
      name: say({ ko: "글로스", en: "Lip gloss", ja: "グロス" }),
      layer: "gloss",
      zone: "lip",
      radius: 18,
      flow: 0.18,
      tip: { flat: 0.6 },
      pigments: [],
      first: 0,
      need: {},
    },
  ];
}

/* ─── 내부 ─────────────────────────── */

function pig(name: string, color: Rgb): Pigment {
  const hex = rgbToHex(color);
  return { name, hex };
}

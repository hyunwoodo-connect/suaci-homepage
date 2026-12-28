import type { Rgb } from "./color";
import { blend, lighten, rgbToHex, tone } from "./color";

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

/** 발랐다고 치는 넓이: 자리가 얼굴 전체인 제품은 칸 수로, 자리가 좁은 제품은 그 자리의 몇 분의 일로 */
export type Need = { share: number } | { cells: number };

/** 왼쪽·오른쪽 반의 칸 수 */
export type Sides = readonly [number, number];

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
  /** 이만큼 덮어야 '발랐다'고 친다: 그 자리 넓이의 몇 분의 일(share) 또는 칸 수(cells, 한 칸은 10×10px) */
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
  const basePigments = [pig("밝게", bright), pig("내 톤", mine), pig("차분하게", calm)],
    coverPigments = [
      pig("피치 코렉터", corrector),
      pig("밝은 톤", brighter),
      pig("내 톤", skin),
      pig("어두운 톤", dark),
    ];
  return [
    // 쿠션: 큰 퍼프로 얼굴 전체 톤을 고르게, 얇게
    {
      id: "base",
      name: "쿠션",
      layer: "base",
      zone: "skin",
      radius: 72,
      flow: 0.07,
      scatter: 0.3,
      tap: 4,
      pigments: basePigments,
      first: 1,
      need: { share: 0.4 },
    },
    // 크림: 톡톡 두드리면 잘 가려진다
    {
      id: "conceal",
      name: "컨실러",
      layer: "cover",
      zone: "glow",
      radius: 32,
      flow: 0.1,
      scatter: 0.5,
      tap: 8,
      pigments: coverPigments,
      first: 2,
      need: { cells: 160 },
    },
    // 눈썹 펜슬: 결 방향으로 짧게 그어 채운다
    {
      id: "brow",
      name: "눈썹",
      layer: "brow",
      zone: "brow",
      radius: 9,
      flow: 0.1,
      tip: { flat: 0.5, isFollowing: true },
      pigments: [
        { name: "애쉬 브라운", hex: "#85705F" },
        { name: "다크 브라운", hex: "#4E392E" },
        { name: "그레이", hex: "#5E5753" },
        { name: "블랙", hex: "#2A2220" },
      ],
      first: 1,
      need: { share: 0.5 },
    },
    // 납작한 붓: 눈두덩 모양대로 옆으로 넓게
    {
      id: "eye",
      name: "섀도",
      layer: "eye",
      zone: "eye",
      radius: 23,
      flow: 0.07,
      tip: { flat: 0.75 },
      pigments: [
        { name: "아이보리", hex: "#F3E6D4" },
        { name: "샴페인", hex: "#EBCFB2" },
        { name: "베이지", hex: "#DDB79A" },
        { name: "피치", hex: "#F2A27E" },
        { name: "코랄", hex: "#E77E62" },
        { name: "핑크", hex: "#E79AB0" },
        { name: "로즈", hex: "#B8667A" },
        { name: "브라운", hex: "#8C5236" },
        { name: "다크브라운", hex: "#4E2A1C" },
        { name: "버건디", hex: "#7A2E3F" },
        { name: "카키", hex: "#6E6B3A" },
        { name: "네이비", hex: "#2E3A6E" },
        { name: "라벤더", hex: "#A58AD0" },
        { name: "골드", hex: "#C9A04A" },
        { name: "블랙", hex: "#241E20" },
      ],
      first: 7,
      need: { share: 0.3 },
    },
    // 펜: 또렷한 선, 빨리 빼면 가늘어진다
    {
      id: "liner",
      name: "아이라인",
      layer: "ink",
      zone: "lineZone",
      radius: 3.6,
      flow: 0.65,
      tip: { hard: 1 },
      isTapered: true,
      pigments: [
        { name: "블랙", hex: "#1D1614" },
        { name: "브라운", hex: "#3A2418" },
        { name: "버건디", hex: "#5A1A2A" },
        { name: "네이비", hex: "#1C2550" },
      ],
      first: 0,
      need: { cells: 24 },
    },
    // 솔: 쓸어 올릴수록 속눈썹이 짙어진다
    {
      id: "lash",
      name: "마스카라",
      layer: "lash",
      zone: "lash",
      radius: 20,
      flow: 0.34,
      pigments: [],
      first: 0,
      need: { share: 0.45 },
    },
    // 가루, 큰 붓: 넓고 옅게, 가루가 흩어지듯
    {
      id: "cheek",
      name: "블러셔",
      layer: "face",
      zone: "skin",
      radius: 84,
      flow: 0.024,
      scatter: 0.15,
      fade: 9,
      pigments: [
        { name: "피치", hex: "#F6A486" },
        { name: "핑크", hex: "#F28FA6" },
        { name: "코랄", hex: "#F07A6A" },
        { name: "로즈", hex: "#D9667E" },
        { name: "라벤더", hex: "#C6A3E0" },
        { name: "브릭", hex: "#B8553F" },
      ],
      first: 0,
      need: { cells: 420 },
    },
    // 사선 붓: 쓸어 가는 방향으로 길쭉하게
    {
      id: "contour",
      name: "쉐딩",
      layer: "shade",
      zone: "skin",
      radius: 52,
      flow: 0.06,
      scatter: 0.2,
      fade: 7,
      pigments: [
        { name: "토프", hex: "#C4A797" },
        { name: "브라운", hex: "#B39480" },
        { name: "딥", hex: "#9C7B66" },
      ],
      first: 0,
      need: { cells: 360 },
    },
    // 손끝으로 얹는 빛
    {
      id: "high",
      name: "하이라이터",
      layer: "light",
      zone: "glow",
      radius: 30,
      flow: 0.06,
      tap: 2,
      pigments: [
        { name: "샴페인", hex: "#FFE9C4" },
        { name: "펄", hex: "#FFFFFF" },
        { name: "핑크", hex: "#FFD3DE" },
        { name: "골드", hex: "#F5D58A" },
      ],
      first: 0,
      need: { cells: 90 },
    },
    // 알갱이: 번지지 않고 톡톡 박힌다
    {
      id: "glitter",
      name: "글리터",
      layer: "glitter",
      zone: "any",
      radius: 12,
      flow: 1,
      grains: 5,
      tap: 3,
      pigments: [],
      first: 0,
      need: { cells: 40 },
    },
    // 물: 옅게 스며든다. 여러 번 덧발라야 진해진다
    {
      id: "tint",
      name: "틴트",
      layer: "lip",
      zone: "lip",
      radius: 19,
      flow: 0.045,
      pigments: [
        { name: "체리", hex: "#C2183A" },
        { name: "코랄", hex: "#F0603F" },
        { name: "로즈", hex: "#C8466A" },
        { name: "오렌지", hex: "#F07A22" },
        { name: "플럼", hex: "#7A2460" },
        { name: "레드", hex: "#D01A22" },
        { name: "핑크", hex: "#F0709A" },
      ],
      first: 0,
      need: { share: 0.55 },
    },
    // 납작한 단면: 한 번에 색이 올라오고 가장자리가 또렷하다
    {
      id: "stick",
      name: "립스틱",
      layer: "lip",
      zone: "lip",
      radius: 16,
      flow: 0.2,
      tip: { hard: 0.7, flat: 0.55 },
      pigments: [
        { name: "누드", hex: "#DDA08F" },
        { name: "MLBB", hex: "#BE7172" },
        { name: "말린 장미", hex: "#B5656A" },
        { name: "코랄 브릭", hex: "#C4573F" },
        { name: "코랄", hex: "#F0705A" },
        { name: "로즈", hex: "#D4506E" },
        { name: "레드", hex: "#C8202F" },
        { name: "버건디", hex: "#6E1A33" },
        { name: "브라운", hex: "#7E4634" },
        { name: "핑크", hex: "#F28CA8" },
        { name: "플럼", hex: "#6B2A5A" },
      ],
      first: 2,
      need: { share: 0.6 },
    },
    // 투명한 막: 색은 그대로 두고 빛만 얹는다
    {
      id: "gloss",
      name: "글로스",
      layer: "gloss",
      zone: "lip",
      radius: 18,
      flow: 0.18,
      tip: { flat: 0.6 },
      pigments: [],
      first: 0,
      need: { share: 0.45 },
    },
  ];
}

/**
 * 넉넉히 바른 제품들. covered 는 제품마다 덮은 칸 수(왼쪽 반, 오른쪽 반), zoneCells 는 자리마다의 칸 수.
 * 같은 자리를 덧칠한 것은 늘지 않고, 얼굴의 왼쪽과 오른쪽을 각각 채워야 한다(한쪽 눈만 하고 깨지 않게)
 */
export function appliedProducts(
  products: readonly Product[],
  covered: Readonly<Record<string, Sides>>,
  zoneCells: Readonly<Record<ZoneName, Sides>>,
): ProductId[] {
  const isEnough = (product: Product) => {
    const done = covered[product.id] ?? [0, 0],
      zone = zoneCells[product.zone],
      need = product.need;
    const sideNeed = (side: 0 | 1) => ("share" in need ? zone[side] * need.share : need.cells / 2);
    return done[0] >= sideNeed(0) && done[1] >= sideNeed(1);
  };
  return products.filter(isEnough).map((product) => product.id);
}

/* ─── 내부 ─────────────────────────── */

function pig(name: string, color: Rgb): Pigment {
  const hex = rgbToHex(color);
  return { name, hex };
}

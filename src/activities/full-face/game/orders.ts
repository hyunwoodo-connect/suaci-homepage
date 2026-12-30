import { say } from "@/lib/game-words";

import type { ProductId } from "./products";

// 오늘 약속: 판마다 손님이 다른 주문을 들고 온다. 바를 것 일곱 가지와 하지 말 것이 있고,
// 네 가지를 바르면 사정이 한 번 바뀐다(남은 것 하나가 다른 것으로 바뀐다)

/** 바를 것 하나. tone 이 있으면 그 색으로 발라야 점수가 온전하다 */
export interface Step {
  product: ProductId;
  tone?: string;
}

/** 도중에 바뀌는 사정: out 을 빼고 into 를 넣는다 */
export interface Twist {
  says: string;
  out: ProductId;
  into: Step;
}

/** 주문 하나 */
export interface Order {
  id: string;
  /** 손님이 들어오며 하는 말 */
  says: string;
  steps: readonly Step[];
  /** 하지 말라는 것(바르면 점수가 깎인다) */
  avoid: readonly ProductId[];
  /** 하지 말라는 것을 손님이 말로 하는 한마디(없으면 빈 글) */
  skip: string;
  twist: Twist;
}

/** 이만큼 바르면 사정이 바뀐다 */
export const TWIST_AFTER = 4;

const CHERRY = "#C2183A",
  RED = "#C8202F",
  MLBB = "#BE7172",
  NUDE = "#DDA08F",
  PINK_TINT = "#F0709A",
  CORAL_TINT = "#F0603F",
  PEACH_CHEEK = "#F6A486",
  PINK_CHEEK = "#F28FA6",
  CORAL_CHEEK = "#F07A6A",
  PEACH_EYE = "#F2A27E",
  BROWN_EYE = "#8C5236",
  PINK_EYE = "#E79AB0",
  BEIGE_EYE = "#DDB79A",
  BLACK_LINE = "#1D1614",
  BROWN_LINE = "#3A2418";

/** 주문들 */
export const ORDERS: readonly Order[] = [
  {
    id: "monday",
    says: say({
      ko: "9시 회의예요. 자연스럽게 해 주세요.",
      en: "I have a 9 a.m. meeting. Keep it natural.",
      ja: "9時から会議です。ナチュラルにお願いします。",
    }),
    steps: [
      { product: "base" },
      { product: "conceal" },
      { product: "brow" },
      { product: "lash" },
      { product: "cheek", tone: PEACH_CHEEK },
      { product: "tint", tone: CORAL_TINT },
      { product: "high" },
    ],
    avoid: ["glitter"],
    skip: say({ ko: "글리터는 빼 주세요.", en: "No glitter, please.", ja: "グリッターはなしで。" }),
    twist: {
      says: say({
        ko: "제가 발표하게 됐어요! 입술은 또렷하게요.",
        en: "Now I have to present! Bold lips, please.",
        ja: "発表することになりました！リップははっきりめで。",
      }),
      out: "tint",
      into: step("stick", MLBB),
    },
  },
  {
    id: "date",
    says: say({
      ko: "7시에 소개팅이에요. 은은하게 해 주세요.",
      en: "Blind date at 7. Something soft, please.",
      ja: "7時にデートなんです。ふんわりめでお願いします。",
    }),
    steps: [
      { product: "base" },
      { product: "brow" },
      { product: "eye", tone: PEACH_EYE },
      { product: "lash" },
      { product: "cheek", tone: PINK_CHEEK },
      { product: "tint", tone: PINK_TINT },
      { product: "gloss" },
    ],
    avoid: ["contour"],
    skip: say({
      ko: "쉐딩은 빼 주세요.",
      en: "No contour, please.",
      ja: "シェーディングはなしで。",
    }),
    twist: {
      says: say({
        ko: "장소가 와인바로 바뀌었어요! 글리터 조금만요.",
        en: "It's a wine bar now! A little glitter, please.",
        ja: "ワインバーに変わりました！グリッターを少し。",
      }),
      out: "gloss",
      into: step("glitter"),
    },
  },
  {
    id: "wedding",
    says: say({
      ko: "친구 결혼식이에요. 화사하게 해 주세요.",
      en: "It's my friend's wedding. Make me glow.",
      ja: "友だちの結婚式です。華やかにお願いします。",
    }),
    steps: [
      { product: "base" },
      { product: "contour" },
      { product: "eye", tone: BROWN_EYE },
      { product: "liner", tone: BLACK_LINE },
      { product: "lash" },
      { product: "stick", tone: RED },
      { product: "high" },
    ],
    avoid: [],
    skip: "",
    twist: {
      says: say({
        ko: "제가 부케를 받는대요! 블러셔도 해 주세요.",
        en: "I'm catching the bouquet! Add some blush.",
        ja: "ブーケをもらうことに！チークもお願いします。",
      }),
      out: "high",
      into: step("cheek", CORAL_CHEEK),
    },
  },
  {
    id: "store",
    says: say({
      ko: "편의점 갈 건데, 가볍게만 해 주세요.",
      en: "Just going to the store. Keep it light.",
      ja: "コンビニに行くだけなので、軽めで。",
    }),
    steps: [
      { product: "base" },
      { product: "conceal" },
      { product: "brow" },
      { product: "cheek", tone: PEACH_CHEEK },
      { product: "tint", tone: CHERRY },
      { product: "lash" },
      { product: "gloss" },
    ],
    avoid: ["glitter", "contour"],
    skip: say({
      ko: "글리터랑 쉐딩은 빼 주세요.",
      en: "No glitter or contour, please.",
      ja: "グリッターとシェーディングはなしで。",
    }),
    twist: {
      says: say({
        ko: "친구들도 온대요! 아이라인도요.",
        en: "My friends are coming! Add eyeliner.",
        ja: "友だちも来るって！アイラインもお願いします。",
      }),
      out: "gloss",
      into: step("liner", BROWN_LINE),
    },
  },
  {
    id: "festival",
    says: say({
      ko: "페스티벌 가요! 화려하게 해 주세요.",
      en: "I'm off to a festival! Go bold.",
      ja: "フェスに行きます！派手にお願いします。",
    }),
    steps: [
      { product: "base" },
      { product: "eye", tone: PINK_EYE },
      { product: "glitter" },
      { product: "liner", tone: BLACK_LINE },
      { product: "cheek", tone: CORAL_CHEEK },
      { product: "stick", tone: RED },
      { product: "gloss" },
    ],
    avoid: [],
    skip: "",
    twist: {
      says: say({
        ko: "비가 온대요! 마스카라도요.",
        en: "It's going to rain! Add mascara.",
        ja: "雨が降るそうです！マスカラもお願いします。",
      }),
      out: "gloss",
      into: step("lash"),
    },
  },
  {
    id: "interview",
    says: say({
      ko: "면접이에요. 단정하게 해 주세요.",
      en: "I have an interview. Neat and tidy, please.",
      ja: "面接です。きちんとした感じでお願いします。",
    }),
    steps: [
      { product: "base" },
      { product: "conceal" },
      { product: "brow" },
      { product: "eye", tone: BEIGE_EYE },
      { product: "lash" },
      { product: "stick", tone: NUDE },
      { product: "contour" },
    ],
    avoid: ["glitter"],
    skip: say({ ko: "글리터는 빼 주세요.", en: "No glitter, please.", ja: "グリッターはなしで。" }),
    twist: {
      says: say({
        ko: "화상 면접으로 바뀌었어요! 쉐딩 말고 블러셔요.",
        en: "It's a video call now! Blush instead of contour.",
        ja: "オンライン面接に変わりました！シェーディングはやめてチークで。",
      }),
      out: "contour",
      into: step("cheek", PEACH_CHEEK),
    },
  },
];

/** 이번 판의 주문을 고른다. 방금 한 주문은 다시 내지 않는다. roll 은 0 이상 1 미만 */
export function pickOrder(lastId: string | null, roll: number): Order {
  const pool = ORDERS.filter((order) => order.id !== lastId),
    spot = roll * pool.length,
    at = Math.floor(spot),
    last = pool.length - 1,
    index = Math.min(last, at);
  return pool[index];
}

/**
 * 사정이 바뀐 뒤의 바를 것. 빼라는 것을 이미 발랐으면 아직 안 바른 마지막 것을 대신 뺀다
 * (바른 것을 무르지 않는다). 다 발랐거나 넣을 것이 이미 있으면 그대로 둔다
 */
export function twisted(
  steps: readonly Step[],
  done: readonly ProductId[],
  twist: Twist,
): readonly Step[] {
  const has = steps.some((each) => each.product === twist.into.product);
  if (has) return steps;
  const open = steps.filter((each) => !done.includes(each.product));
  if (open.length === 0) return steps;
  const named = open.find((each) => each.product === twist.out),
    out = named ?? open[open.length - 1];
  return steps.map((each) => (each === out ? twist.into : each));
}

/* ─── 내부 ─────────────────────────── */

function step(product: ProductId, tone?: string): Step {
  return tone ? { product, tone } : { product };
}

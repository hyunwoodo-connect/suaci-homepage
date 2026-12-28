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
  /** 끝난 뒤의 한 줄: 잘 됐을 때와 무난했을 때 */
  ends: { good: string; fine: string };
  twist: Twist;
}

/** 이만큼 바르면 사정이 바뀐다 */
export const TWIST_AFTER = 4;
/** 사정이 바뀐 뒤 남은 것을 이 시간(초) 안에 끝내면 막판 점수를 다 받는다 */
export const RUSH_SECONDS = 40;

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
    says: "9시 회의예요. 사람처럼만 보이게요.",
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
    skip: "반짝이는 빼고요.",
    ends: {
      good: "회의에서 아무도 안 졸았다. 얼굴 덕이라고 믿기로 했다.",
      fine: "사람처럼은 보였다. 9시치고는 선방이다.",
    },
    twist: {
      says: "발표를 제가 한대요. 입술은 또렷하게요.",
      out: "tint",
      into: step("stick", MLBB),
    },
  },
  {
    id: "date",
    says: "7시에 소개팅이에요. 꾸민 듯 안 꾸민 듯.",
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
    skip: "쉐딩은 빼고요.",
    ends: {
      good: "상대가 메뉴판을 거꾸로 들고 있었다.",
      fine: "꾸민 듯 꾸몄다. 안 꾸민 듯은 다음에.",
    },
    twist: {
      says: "사진보다 실물이 낫대요. 반짝이 조금만요.",
      out: "gloss",
      into: step("glitter"),
    },
  },
  {
    id: "wedding",
    says: "전 애인 결혼식이에요. 이유는 묻지 마요.",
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
    ends: {
      good: "신부보다 사진이 잘 나왔다. 일부러는 아니다.",
      fine: "하객 사진 뒷줄에서 무난했다.",
    },
    twist: {
      says: "부케를 제가 받는대요. 볼에 생기도요.",
      out: "high",
      into: step("cheek", CORAL_CHEEK),
    },
  },
  {
    id: "store",
    says: "편의점만 갔다 올 건데요, 혹시 모르니까.",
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
    skip: "반짝이랑 쉐딩은 빼고요.",
    ends: {
      good: "편의점 알바가 영수증을 두 번 줬다.",
      fine: "혹시 모르는 일은 없었다. 삼각김밥은 샀다.",
    },
    twist: {
      says: "편의점 앞에 걔가 있대요. 눈매도요.",
      out: "gloss",
      into: step("liner", BROWN_LINE),
    },
  },
  {
    id: "festival",
    says: "페스티벌 가요. 오늘은 과해도 돼요.",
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
    ends: {
      good: "전광판에 3초 잡혔다. 친구들이 캡처했다.",
      fine: "과해도 된다고 했는데 덜 과했다.",
    },
    twist: { says: "비 온대요. 속눈썹은 단단히요.", out: "gloss", into: step("lash") },
  },
  {
    id: "interview",
    says: "면접이에요. 단정하게, 눈썹이 인상이래요.",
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
    skip: "반짝이는 빼고요.",
    ends: {
      good: "면접관이 눈썹을 보고 끄덕였다. 아마도.",
      fine: "단정했다. 눈썹이 조금 겸손했다.",
    },
    twist: {
      says: "화상 면접으로 바뀌었대요. 쉐딩 말고 혈색이요.",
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

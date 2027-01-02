import type { PartItem } from "./items";
import { ITEMS } from "./items";

// 아바타 꾸미기 부품. 몸은 그대로 두고 뼈에 부품을 끼운다. 칸(slot)마다 하나씩, 같은 칸에 새로 끼우면 바뀐다.
// 부품은 아이템 표(items.ts)에 적는다.
// 맞춤 숫자는 머리·손 크기에 대한 비율이고, 모두 눈으로 맞춘 값이다(폰 크기 화면에서 다시 본 값)

/** 뼈대가 있는 몸 에셋 */
export const AVATAR_BODY = "SUACI_AV";

/** 고를 수 있는 다른 몸(짧은 바지·눈썹). 뼈대는 AVATAR_BODY 와 같고 겉몸만 다르다 */
export const AVATAR_BODY_B = "body_b";

/** 고를 수 있는 몸. 차림의 빈 값은 아직 안 고른 것이고 a 로 그린다 */
export const BODIES = ["a", "b"] as const;

/** 몸 하나 */
export type BodyId = (typeof BODIES)[number];

/** 곁에 떠 다니는 고양이 에셋 */
export const AVATAR_COMPANION = "cat_lime";

/** 부품을 끼우는 칸: 전신 의상, 머리, 머리 위에 얹는 것, 얼굴, 귀(좌우 한 쌍), 등(날개·망토), 허리에 두르는 것, 손에 든 것, 발밑, 곁에 떠다니는 펫 */
export const PART_SLOTS = [
  "suit",
  "hair",
  "hat",
  "face",
  "ear",
  "back",
  "waist",
  "hand",
  "board",
  "pet",
] as const;

/** 부품 칸 */
export type PartSlot = (typeof PART_SLOTS)[number];

/**
 * 부품 하나가 어디에 어떻게 붙나:
 * suit — 겉몸을 통째로 바꾼다(rig-suit)
 * hair — 머리 너비 대비 폭(w), 머리 꼭대기에서 얹는 높이(top, 머리 높이 비율), 앞으로 나온 정도(f, 머리 깊이 비율)
 * hat — 폭(w, 머리 너비 비율), 머리 꼭대기에서 아래로 눌러 쓰는 깊이(sink, 머리 높이 비율), 머리를 통째로 덮는지(isClosed — 밖으로 나오는 머리카락을 감춘다)
 * face — 폭(w), 머리 가운데 기준 높이(y), 얼굴 앞으로 나오는 정도(f)
 * ear  — 머리 높이 대비 길이(h), 머리 가운데 기준 높이(y)
 * hand — 드는 손뼈, 가장 긴 변의 길이(size, 몸 기준), 늘어뜨려 드는지(hang — 가방)
 * board — 판의 길이(len, 몸 기준)
 * back — 날개 폭(w, 몸 키 기준)과 등에서 붙는 높이(y, 몸 키 비율), 앞면만 고운 모델은 앞뒤로 겹쳐 양쪽에서 보이게(isTwoFaced)
 * waist — 바깥 폭(w, 몸 키 기준)과 골반에서 붙는 높이(y, 몸 키 비율)
 * pet — 가장 긴 변의 길이(size, 몸 키 기준)
 * body 는 한 몸만 입는 것의 주인(없으면 두 몸이 다 입는다) — 머리 모양과 치마처럼 몸을 고른 뜻을 지우는 것에만 적는다.
 * turn 은 앞이 +x 가 아닌 모델을 돌리는 각(도), thin 은 두꺼운 모델을 앞뒤로 누르는 비율
 */
export type PartFit = { body?: BodyId } & (
  | { slot: "suit" }
  | { slot: "hair"; w: number; top: number; f?: number }
  | { slot: "hat"; w: number; sink: number; turn?: number; isClosed?: boolean }
  | { slot: "face"; w: number; y: number; f: number }
  | { slot: "ear"; h: number; y: number }
  | { slot: "hand"; bone: "RightHand" | "LeftHand"; size: number; hang?: boolean }
  | { slot: "board"; len: number }
  | { slot: "back"; w: number; y: number; isTwoFaced?: boolean; thin?: number; turn?: number }
  | { slot: "waist"; w: number; y: number; turn?: number }
  | { slot: "pet"; size: number; turn?: number }
);

/** 끼울 수 있는 부품(키 = 아이템 id) — 아이템 표에서 뽑는다 */
export const PARTS: Readonly<Record<string, PartFit>> = Object.fromEntries(
  Object.entries(ITEMS).flatMap(([id, item]) => (item.kind === "print" ? [] : [[id, fitOf(item)]])),
);

/** 그 몸이 입을 수 있는 것인가(무늬·색·빈 값은 두 몸의 것이다) */
export function fitsBody(item: string, body: BodyId): boolean {
  const owner = PARTS[item]?.body;
  return owner === undefined || owner === body;
}

/** 그 몸만 입는 부품들 */
export function partsOnlyFor(body: BodyId): string[] {
  return Object.keys(PARTS).filter((key) => PARTS[key].body === body);
}

/** 아바타의 모델인가(몸이거나 끼우는 부품) — 이 모델들은 어느 놀이에서든 아바타의 칠(paint)로 칠한다 */
export function isAvatarModel(key: string): boolean {
  return key === AVATAR_BODY || key === AVATAR_BODY_B || Object.hasOwn(PARTS, key);
}

/** 겉몸인가(다른 몸이거나 전신 의상) — 얼굴과 살이 있는 메시라 몸처럼 칠한다 */
export function isSkin(key: string): boolean {
  return key === AVATAR_BODY_B || PARTS[key]?.slot === "suit";
}

/** 전신 의상인가 */
export function isSuit(key: string): boolean {
  return PARTS[key]?.slot === "suit";
}

/** 무지갯빛이 흐르는 부품인가 */
export function isPearl(key: string): boolean {
  return ITEMS[key]?.trait === "pearl";
}

/** 스스로 밝은 부품인가 */
export function isGlowing(key: string): boolean {
  return ITEMS[key]?.trait === "glow";
}

/* ─── 내부 ─────────────────────────── */

// 표의 한 줄에서 끼우는 데 드는 것만(의상은 맞출 숫자가 없다)
function fitOf(item: PartItem): PartFit {
  const owner = item.body ? { body: item.body } : {},
    fit = item.kind === "suit" ? {} : item.fit;
  return { slot: item.kind, ...owner, ...fit } as PartFit;
}

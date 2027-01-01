import type { BodyId, PartSlot } from "./parts";
import { AVATAR_BODY_B, BODIES, fitsBody, PART_SLOTS, PARTS } from "./parts";
import { rarityRank } from "./rarity";

// 아바타의 차림(룩): 옷장 탭마다 무엇을 골랐는지. 옷(윗옷·치마·신발)은 몸 셰이더가 색·무늬로 덮고, 소품은 뼈에 끼운다.
// 고를 수 있는 것은 이 표가 정한다 — 저장해 둔 값도 이 표에 없거나 다른 몸의 것이면 기본으로 읽는다(누구 것인지는 parts.ts 의 body).
// 차림을 읽는 곳이 readLook 하나라 게임·랭킹·친구 섬·도전장의 아바타도 모두 제 몸의 것만 입는다

export type { BodyId } from "./parts";

/** 옷 무늬(512px 그림, 에셋 키는 print_<이름>) */
export const PRINTS = [
  "daisy",
  "ditsy",
  "stripe",
  "patch",
  "rose",
  "gingham",
  // 게임마다 하나씩 — 그 게임의 랜덤박스에서 나온다(무엇이 잠겼는지는 서버의 잠긴 옷 목록이 정한다)
  "calendar",
  "moon",
  "ice_cream",
  "lime_slice",
  "sticky",
  "coin",
  "paper_ball",
  "bubble",
  "chat",
  "recycle",
  "campfire",
  "paper_plane",
  "yarn",
  "window",
  "melody",
  "metro",
  "hoops",
  "plush",
  "jump_rope",
  "nordic",
  "snack",
  "golf",
  "shell",
  // 전설·에픽 옷감 — 빛이 흐른다(outfit-shader 의 uTopFx·uBotFx)
  "aurora",
  "galaxy",
] as const;

/** 처음 입는 흰 윗옷. 흰색은 이것 하나다(다른 윗옷은 무늬) */
const PLAIN_TOP = "#ffffff";

/** 치마 단색(무늬 대신) */
const SKIRT_COLORS = ["#2b2e2d", "#ff5a1f", "#ffd400", "#1e8fff", "#caf15e", "#ff8fbd"] as const;

/** 신발 색 */
const SHOE_COLORS = ["#2b2e2d", "#ff3d2e", "#ffd400", "#caf15e", "#8a5cff", "#b5651d"] as const;

/** 옷장 탭: 옷 셋과 소품 칸들 */
export const LOOK_TABS = ["top", "bot", "shoe", ...PART_SLOTS] as const;

/** 옷장 탭 하나 */
export type LookTab = (typeof LOOK_TABS)[number];

/** 이사할 수 있는 섬(sets.ts 의 섬 이름과 같다). 빈 값은 처음 섬 */
const ISLES: readonly string[] = [
  "holiday",
  "spa",
  "camp",
  "candy",
  "moonlight",
  "orbit",
  "cloudtop",
];

/** 몸마다의 처음 머리 */
const FIRST_HAIR: Readonly<Record<BodyId, string>> = { a: "hair_bob", b: "hair_crop" };

/** 탭마다 고른 것. '' 는 기본(옷)·없음(소품). 윗옷은 무늬 또는 흰색, 치마는 무늬 또는 '#rrggbb', 신발은 '#rrggbb', 소품은 부품 키. isle 은 사는 섬, body 는 고른 몸 */
export type AvatarLook = Record<LookTab | "isle" | "body", string>;

/** 처음 차림: 누구나 똑같이 까만 단발에 흰 옷. 꾸밀 것은 놀면서 모은다 */
export const DEFAULT_LOOK: Readonly<AvatarLook> = {
  top: PLAIN_TOP,
  bot: "",
  shoe: "",
  suit: "",
  hair: "hair_bob",
  hat: "",
  face: "",
  ear: "",
  back: "",
  waist: "",
  hand: "",
  board: "",
  pet: "",
  isle: "",
  body: "",
};

/** 몸마다 따로 입는 칸 — 몸을 바꾸면 그 몸이 마지막에 입었던 것으로 돌아간다. 치마는 아래옷만이 아니라 허리에도 두른다(튀튀) */
const OWN_TABS = ["hair", "bot", "waist"] as const;

/** 한 몸이 마지막에 입었던 제 것 */
export type OwnClothes = Pick<AvatarLook, (typeof OWN_TABS)[number]>;

/** 무늬 이름 → 에셋 키 */
export function printKey(name: string): string {
  return `print_${name}`;
}

/** 그 차림의 몸(아직 안 골랐으면 a) */
export function bodyOf(look: Readonly<AvatarLook>): BodyId {
  return look.body === "b" ? "b" : "a";
}

/** 차림에서 그 몸이 따로 입는 것만 */
export function ownClothes(look: Readonly<AvatarLook>): OwnClothes {
  return { hair: look.hair, bot: look.bot, waist: look.waist };
}

/** 몸을 바꾼 차림. 몸마다 따로 입는 칸은 그 몸이 마지막에 입었던 것(last)으로, 없으면 지금 것 그대로 — 이 몸의 것이 아니면 처음 것으로 */
export function withBody(
  look: Readonly<AvatarLook>,
  body: BodyId,
  last?: Readonly<OwnClothes>,
): AvatarLook {
  const first = firstLook(body),
    next = { ...look, body };
  for (const tab of OWN_TABS) {
    const value = last ? last[tab] : look[tab];
    next[tab] = fitsBody(value, body) ? value : first[tab];
  }
  return settled(next, "back");
}

/** 그 몸의 처음 머리 */
export function firstHair(look: Readonly<AvatarLook>): string {
  const body = bodyOf(look);
  return FIRST_HAIR[body];
}

/** 그 차림의 겉몸 에셋 키: 의상, 없으면 고른 몸. 빈 값은 처음 받은 몸 */
export function skinKey(look: Readonly<AvatarLook>): string {
  if (look.suit !== "") return look.suit;
  return look.body === "b" ? AVATAR_BODY_B : "";
}

/** 이 탭에서 고를 수 있는 것(앞에서부터 옷장 칸 차례). 머리는 맨머리가 없다. body 를 주면 그 몸이 입을 수 있는 것만 */
export function optionsFor(tab: LookTab, body?: BodyId): string[] {
  if (tab === "top") return [PLAIN_TOP, "", ...PRINTS];
  if (tab === "bot") return ["", ...PRINTS, ...SKIRT_COLORS];
  if (tab === "shoe") return ["", ...SHOE_COLORS];
  const parts = Object.keys(PARTS).filter(
    (k) => PARTS[k].slot === tab && (body === undefined || fitsBody(k, body)),
  );
  return tab === "hair" ? parts : ["", ...parts];
}

/** 소품 탭인가 */
export function isPartTab(tab: LookTab): tab is PartSlot {
  return (PART_SLOTS as readonly string[]).includes(tab);
}

/**
 * 아직 받지 못한 것: 옷장의 키(무늬·색·부품) → 그것을 받는 곳의 이름(놀이 이름). 놀이를 깨면 열리는 옷이 여기 든다.
 * 무엇이 잠기고 언제 열리는지는 옷장을 여는 쪽이 정한다 — 아바타는 '아직 못 고른다'는 것만 안다
 */
export type Locks = ReadonlyMap<string, string>;

/** 그 몸으로 아무거나 고른 차림(rand: 0 이상 1 미만). 아직 받지 못한 것(locks)과 에픽·전설은 고르지 않는다 — 귀한 것은 직접 골라 입는다 */
export function randomLook(rand: () => number, locks: Locks, body: BodyId): AvatarLook {
  const look = { ...firstLook(body), body };
  for (const tab of LOOK_TABS) {
    if (tab === "suit") continue;
    // 난수는 탭마다 한 번 — 고를 것이 줄어도 다른 탭의 결과는 그대로다
    const r = rand(),
      options = optionsFor(tab, body).filter((value) => !locks.has(value) && !isFancy(value));
    if (options.length === 0) continue;
    const spread = r * options.length,
      at = Math.floor(spread),
      last = options.length - 1;
    look[tab] = options[Math.min(at, last)];
  }
  return settled(look, "back");
}

/** 키컬러를 바꾸기 전(2026-12-30 전)에 저장된 라임 값 — 지금 라임으로 읽는다 */
const OLD_LIME: Readonly<Record<string, string>> = { "#a9ff39": "#caf15e", "#d2f074": "#caf15e" };

/** 몸을 감싸 내려오는 망토 — 허리의 고리가 뚫고 나온다 */
const CAPE = "moon_cape";

/** 같이 걸칠 수 없는 것을 벗긴 차림: 의상과 그 밑의 옷, 망토와 허리 고리 가운데 방금 고른 쪽(picked)을 남긴다 */
export function settled(look: Readonly<AvatarLook>, picked: LookTab): AvatarLook {
  // 윗옷·아래옷·신발을 고르면 그 옷이 보이게 의상을 벗는다. 의상을 입는 동안 그 셋은 지워지지 않고 쉰다
  const isUnder = picked === "top" || picked === "bot" || picked === "shoe",
    out = isUnder ? { ...look, suit: "" } : { ...look };
  if (out.back !== CAPE || out.waist === "") return out;
  return picked === "waist" ? { ...out, back: "" } : { ...out, waist: "" };
}

/** 저장해 둔 차림을 읽는다: 탭마다 그 몸이 고를 수 있는 값만 받고, 없거나 모르는 값·다른 몸의 것은 그 몸의 처음 것으로 */
export function readLook(raw: unknown): AvatarLook {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_LOOK };
  const rec = raw as Record<string, unknown>,
    picked = BODIES.find((id) => id === rec.body),
    body = picked ?? "a",
    look = firstLook(body);
  for (const tab of LOOK_TABS) {
    const saved = rec[tab],
      v = typeof saved === "string" ? (OLD_LIME[saved] ?? saved) : saved;
    if (typeof v === "string" && optionsFor(tab, body).includes(v)) look[tab] = v;
  }
  if (typeof rec.isle === "string" && ISLES.includes(rec.isle)) look.isle = rec.isle;
  look.body = picked ?? "";
  return settled(look, "back");
}

/** 차림이 받아야 할 에셋 키(끼운 부품과 입은 무늬) */
export function lookAssetKeys(look: Readonly<AvatarLook>): string[] {
  const worn = PART_SLOTS.filter((slot) => slot !== "suit").map((slot) => look[slot]),
    skin = skinKey(look),
    keys = [skin, ...worn].filter((k) => k !== "");
  for (const v of [look.top, look.bot]) {
    if (!isPrint(v)) continue;
    const key = printKey(v);
    keys.push(key);
  }
  return keys;
}

/** 무늬 이름인가 */
export function isPrint(v: string): boolean {
  return (PRINTS as readonly string[]).includes(v);
}

/** 빛이 흐르는 옷감인가 */
export function isShimmer(v: string): boolean {
  return v === "aurora" || v === "galaxy";
}

/* ─── 내부 ─────────────────────────── */

// 그 몸의 처음 차림(몸은 적지 않는다)
function firstLook(body: BodyId): AvatarLook {
  return { ...DEFAULT_LOOK, hair: FIRST_HAIR[body] };
}

// 에픽·전설인가(잠긴 목록을 받지 못한 기기에서도 처음 온 사람에게 거저 입히지 않는다)
function isFancy(value: string): boolean {
  return rarityRank(value) >= 2;
}

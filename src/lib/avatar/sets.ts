import type { AvatarLook, BodyId, Locks, LookTab } from "./outfit";
import { bodyOf, firstHair, settled } from "./outfit";
import { fitsBody, PARTS } from "./parts";

// 한 벌: 섬 하나에 사는 옷 다섯 칸. 쉬는 방법마다 섬이 하나씩 있고, 한 벌을 다 모으면 그 섬으로 이사한다.
// 섬의 모습(하늘·땅·소품)은 lib/refresh-world/isles 가 같은 이름으로 가진다. 무엇을 가졌는지는 잠긴 옷 목록(서버)이 정한다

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

/** 한 벌의 다섯 칸: 칸 이름 → 옷 */
export const SETS: Readonly<Record<IsleId, Readonly<Partial<Record<LookTab, string>>>>> = {
  holiday: {
    suit: "suit_aloha",
    hat: "sun_hat",
    face: "sunglass",
    board: "board",
    pet: "pet_turtle",
  },
  spa: {
    suit: "suit_robe",
    hat: "towel_turban",
    face: "face_pack",
    waist: "duck_ring",
    pet: "pet_duck",
  },
  camp: {
    suit: "suit_camper",
    hat: "beanie",
    back: "camp_pack",
    hand: "lantern",
    pet: "gumiho",
  },
  candy: {
    suit: "suit_scoop",
    hat: "cupcake_hat",
    face: "glass_heart",
    back: "butterfly",
    pet: "unicorn",
  },
  moonlight: {
    suit: "suit_pajama",
    hat: "nightcap",
    hair: "hair_holo",
    waist: "moon_ring",
    pet: "star_whale",
  },
  orbit: {
    suit: "suit_astro",
    hat: "helmet_astro",
    back: "jetpack",
    board: "ray_board",
    pet: "moon_jelly",
  },
  cloudtop: {
    suit: "suit_cloud",
    hat: "winged_crown",
    back: "angel_wings",
    waist: "cloud_ring",
    pet: "pet_sheep",
  },
};

/** 섬의 옷들을 [칸, 옷] 으로. body 를 주면 그 몸이 입을 수 있는 것만(그 몸의 한 벌) */
export function piecesOf(isle: IsleId, body?: BodyId): [LookTab, string][] {
  const pieces = Object.entries(SETS[isle]) as [LookTab, string][];
  return body ? pieces.filter(([, item]) => fitsBody(item, body)) : pieces;
}

/** 가진 칸의 수(body 를 주면 그 몸의 한 벌에서) */
export function ownedOf(isle: IsleId, locks: Locks, body?: BodyId): number {
  return piecesOf(isle, body).filter(([, item]) => !locks.has(item)).length;
}

/** 이만큼 모으면 그 섬으로 이사할 수 있다. 나머지 칸은 그 섬의 소품과 표지를 마저 데려온다 */
export const MOVE_IN = 3;

/** 그 섬에 살 수 있나. 어느 몸의 옷이든 센다 — 몸을 바꿨다고 살던 섬을 잃지 않는다 */
export function canMoveIn(isle: IsleId, locks: Locks): boolean {
  return ownedOf(isle, locks) >= MOVE_IN;
}

/** 그 몸의 한 벌을 다 모았나 */
export function isComplete(isle: IsleId, locks: Locks, body: BodyId): boolean {
  return ownedOf(isle, locks, body) === piecesOf(isle, body).length;
}

/** 다음에 얻을 섬: 아직 못 모은 것 가운데 가장 많이 모은 것(같으면 쉬운 것). 다 모았으면 null */
export function nextIsle(locks: Locks, body: BodyId): IsleId | null {
  const left = ISLE_IDS.filter((isle) => !isComplete(isle, locks, body));
  const ranked = [...left].sort((a, b) => ownedOf(b, locks, body) - ownedOf(a, locks, body));
  return ranked[0] ?? null;
}

/** 섬의 이름인가 */
export function isIsle(value: string): value is IsleId {
  return (ISLE_IDS as readonly string[]).includes(value);
}

/** 이 차림에 그 섬의 한 벌을 입힌 것. 한 벌에 없는 얼굴·등·허리·손·보드는 비운다 */
export function dressAs(look: Readonly<AvatarLook>, isle: IsleId): AvatarLook {
  const body = bodyOf(look),
    own = piecesOf(isle, body),
    pieces = Object.fromEntries(own);
  // 다른 섬의 한 벌에서 온 머리는 따라오지 않는다
  const from = isleOf(look.hair),
    hair = from !== null && from !== isle ? firstHair(look) : look.hair;
  return { ...look, hair, face: "", back: "", waist: "", hand: "", board: "", ...pieces, isle };
}

/** 그 섬의 옷 가운데 받은 것만 입힌 것 — 다 모으기 전에 이사할 때 */
export function dressOwned(look: Readonly<AvatarLook>, isle: IsleId, locks: Locks): AvatarLook {
  const dressed: AvatarLook = { ...look, isle },
    body = bodyOf(look);
  for (const [tab, item] of piecesOf(isle, body)) if (!locks.has(item)) dressed[tab] = item;
  // 걸치고 있던 망토는 섬의 허리 고리와 서로 뚫는다 — 고리가 남는다
  return settled(dressed, "waist");
}

/** 그 섬에서 받은 옷을 모두 입고 있나(받은 것이 없으면 아니다) */
export function wearsOwned(look: Readonly<AvatarLook>, isle: IsleId, locks: Locks): boolean {
  const body = bodyOf(look),
    mine = piecesOf(isle, body).filter(([, item]) => !locks.has(item));
  return mine.length > 0 && mine.every(([tab, item]) => look[tab] === item);
}

/** 지금 한 벌을 통째로 입고 있는 섬. 아니면 null */
export function wornSet(look: Readonly<AvatarLook>): IsleId | null {
  const body = bodyOf(look),
    worn = ISLE_IDS.find((isle) => piecesOf(isle, body).every(([tab, item]) => look[tab] === item));
  return worn ?? null;
}

/** 그 옷이 드는 섬(어느 섬의 것도 아니면 null) */
export function isleOf(item: string): IsleId | null {
  return ISLE_IDS.find((isle) => piecesOf(isle).some(([, piece]) => piece === item)) ?? null;
}

/** 한 벌의 옷 가운데 뼈에 끼우는 부품의 에셋 키 */
export function setModelKeys(isle: IsleId): string[] {
  return piecesOf(isle)
    .map(([, item]) => item)
    .filter((item) => Object.hasOwn(PARTS, item));
}

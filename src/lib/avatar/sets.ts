import type { AvatarLook, Locks, LookTab } from "./outfit";
import { DEFAULT_LOOK, optionsFor } from "./outfit";
import { PARTS } from "./parts";

// 한 벌: 섬 하나에 사는 옷 다섯 칸. 쉬는 방법마다 섬이 하나씩 있고, 한 벌을 다 모으면 그 섬으로 이사한다.
// 섬의 모습(하늘·땅·소품)은 lib/refresh-world/isles 가 같은 이름으로 가진다. 무엇을 가졌는지는 잠긴 옷 목록(서버)이 정한다

/** 한 벌이 사는 섬의 이름. 모으기 쉬운 것부터 */
export const ISLE_IDS = ["holiday", "candy", "moonlight", "cloudtop"] as const;

/** 섬 하나 */
export type IsleId = (typeof ISLE_IDS)[number];

/** 한 벌의 다섯 칸: 칸 이름 → 옷 */
export const SETS: Readonly<Record<IsleId, Readonly<Partial<Record<LookTab, string>>>>> = {
  holiday: {
    hat: "sun_hat",
    face: "sunglass",
    top: "stripe",
    waist: "duck_ring",
    pet: "pet_turtle",
  },
  candy: {
    hat: "cupcake_hat",
    hair: "hair_twin",
    top: "ice_cream",
    waist: "tutu",
    pet: "unicorn",
  },
  moonlight: {
    hat: "nightcap",
    hair: "hair_holo",
    top: "galaxy",
    back: "moon_cape",
    pet: "star_whale",
  },
  cloudtop: {
    hat: "winged_crown",
    top: "aurora",
    back: "angel_wings",
    waist: "cloud_ring",
    pet: "pet_sheep",
  },
};

/** 섬의 옷들을 [칸, 옷] 으로 */
export function piecesOf(isle: IsleId): [LookTab, string][] {
  return Object.entries(SETS[isle]) as [LookTab, string][];
}

/** 가진 칸의 수 */
export function ownedOf(isle: IsleId, locks: Locks): number {
  return piecesOf(isle).filter(([, item]) => !locks.has(item)).length;
}

/** 한 벌을 다 모았나 */
export function isComplete(isle: IsleId, locks: Locks): boolean {
  return ownedOf(isle, locks) === piecesOf(isle).length;
}

/** 다음에 얻을 섬: 아직 못 모은 것 가운데 가장 많이 모은 것(같으면 쉬운 것). 다 모았으면 null */
export function nextIsle(locks: Locks): IsleId | null {
  const left = ISLE_IDS.filter((isle) => !isComplete(isle, locks));
  const ranked = [...left].sort((a, b) => ownedOf(b, locks) - ownedOf(a, locks));
  return ranked[0] ?? null;
}

/** 섬의 이름인가 */
export function isIsle(value: string): value is IsleId {
  return (ISLE_IDS as readonly string[]).includes(value);
}

/** 이 차림에 그 섬의 한 벌을 입힌 것. 무늬가 치마에도 있으면 위아래를 맞추고, 가리는 보드와 등·허리는 비운다 */
export function dressAs(look: Readonly<AvatarLook>, isle: IsleId): AvatarLook {
  const pieces = SETS[isle],
    print = pieces.top ?? "";
  const bot = optionsFor("bot").includes(print) ? print : look.bot;
  // 다른 섬의 한 벌에서 온 머리는 따라오지 않는다
  const from = isleOf(look.hair),
    hair = from !== null && from !== isle ? DEFAULT_LOOK.hair : look.hair;
  return { ...look, hair, face: "", back: "", waist: "", board: "", bot, ...pieces, isle };
}

/** 지금 한 벌을 통째로 입고 있는 섬. 아니면 null */
export function wornSet(look: Readonly<AvatarLook>): IsleId | null {
  const worn = ISLE_IDS.find((isle) => piecesOf(isle).every(([tab, item]) => look[tab] === item));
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

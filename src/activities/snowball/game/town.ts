import type { Rng } from "@/lib/game-kit/random";

import { distance } from "./math";

// 마당의 배치: 판마다 눈사람 자리 셋, 염화칼슘을 뿌린 길, 볕 든 땅, 눈사람에게 줄 것을 새로 놓는다.
// 첫 자리는 길 위쪽의 눈 많은 마당에, 나머지 둘은 길 건너 볕이 군데군데 든 마당에 있다

/** 마당의 끝(가운데에서, m) */
export const EDGE = { x: 9, z: 11 } as const;
/** 눈사람 자리 둘레의 밟아 다진 땅(m) — 여기서는 눈이 더 붙지 않는다 */
export const APRON = 2;
/** 처음 놓인 눈덩이의 반지름(m) */
export const FIRST = 0.5;
/** 눈 위를 1m 굴리면 느는 반지름(m) */
export const GROWTH = 0.028;

/** 땅 위의 자리 */
export interface Spot {
  x: number;
  z: number;
}

/** 볕이 들어 눈이 녹은 땅 */
export interface Patch extends Spot {
  r: number;
}

/** 눈사람에게 줄 것 */
const WEARS = ["carrot", "hat", "scarf"] as const;
/** 줄 것의 이름 */
export type WearKind = (typeof WEARS)[number];

/** 눈밭에 놓인 줄 것 */
export interface Wear extends Spot {
  id: number;
  kind: WearKind;
  turn: number;
  isTaken: boolean;
}

/** 눈사람의 한 덩이가 바라는 크기 */
export interface Wish {
  part: "body" | "head";
  /** 바라는 반지름(m) */
  r: number;
}

/** 눈사람 자리: 몸통, 머리의 차례로 바란다 */
export interface Site extends Spot {
  wishes: readonly Wish[];
}

/** 마당 하나 */
export interface Town {
  /** 출발하는 자리 */
  start: Spot;
  sites: readonly Site[];
  /** 염화칼슘을 뿌린 길: 가로로 마당을 가른다 */
  road: { z: number; half: number };
  patches: readonly Patch[];
  wears: readonly Wear[];
}

const NW: Spot = { x: -5.2, z: -8.1 },
  NE: Spot = { x: 5.2, z: -8.1 },
  TOP: Spot = { x: 0, z: -8.1 },
  SW: Spot = { x: -5.3, z: 6 },
  SE: Spot = { x: 5.3, z: 6 };
/** 자리 셋의 차례 — 첫 자리는 늘 뒤쪽이라 출발하면 화면 위에 보인다 */
const TRIOS: readonly (readonly Spot[])[] = [
  [NW, SW, SE],
  [NE, SE, SW],
  [TOP, SW, SE],
  [TOP, SE, SW],
];
/** 바라는 크기(몸통·머리): 뒤의 눈사람일수록 크다 */
const SIZES = [
  [0.62, 0.45],
  [0.78, 0.54],
  [0.92, 0.62],
] as const;
/** 자리 곁의 것 말고, 길 건너 마당에 볕이 더 든 데의 수 */
const PATCHES = 4;

/** 마당을 새로 놓는다 */
export function layTown(rng: Rng): Town {
  const road = { z: between(rng, 0.5, 0.9), half: 1.35 },
    sites = laySites(rng),
    start = startBy(sites[0]),
    patches = layPatches(rng, sites, start, road),
    wears = layWears(rng, { start, sites, road, patches });
  return { start, sites, road, patches, wears };
}

/** 그 자리는 눈이 녹는 데인가: 길 위거나 볕 든 땅 */
export function isMelting(town: Town, x: number, z: number): boolean {
  const across = z - town.road.z;
  if (Math.abs(across) < town.road.half) return true;
  return town.patches.some((patch) => distance(patch, { x, z }) < patch.r);
}

/** 눈을 녹이러 갈 가장 가까운 데: 길이거나 볕 든 땅 */
export function nearestThaw(town: Town, from: Spot): Spot {
  const across = from.z - town.road.z;
  let best: Spot = { x: from.x, z: town.road.z },
    least = Math.abs(across);
  for (const patch of town.patches) {
    const far = distance(patch, from);
    if (far >= least) continue;
    least = far;
    best = patch;
  }
  return best;
}

/* ─── 내부 ─────────────────────────── */

function between(rng: Rng, from: number, to: number): number {
  return from + (to - from) * rng();
}

// 첫 자리로 곧장 굴리면 크기가 딱 맞게 크는 거리에 선다
function startBy(first: Site): Spot {
  const [body] = first.wishes,
    run = (body.r - FIRST) / GROWTH + APRON - 0.6;
  return { x: first.x * 0.9, z: first.z + run };
}

function laySites(rng: Rng): Site[] {
  const roll = rng() * TRIOS.length,
    trio = TRIOS[Math.floor(roll)];
  return trio.map((one, i) => {
    const [body, head] = SIZES[i],
      // 첫 자리는 곧장 굴려 맞는 거리라 크기를 흔들지 않는다
      sway = i === 0 ? 0 : between(rng, -0.03, 0.03);
    return {
      x: one.x + between(rng, -0.6, 0.6),
      z: one.z + between(rng, -0.4, 0.4),
      wishes: [
        { part: "body", r: body + sway },
        { part: "head", r: head + sway * 0.6 },
      ],
    };
  });
}

// 자리마다 곁에 볕 든 땅이 하나 있고(너무 큰 눈덩이를 줄이는 데), 길 건너 마당에는 군데군데 더 있다
function layPatches(rng: Rng, sites: readonly Site[], start: Spot, road: Town["road"]): Patch[] {
  const out: Patch[] = [],
    [first] = sites;
  const isFree = (x: number, z: number, r: number, gap: number) => {
    const across = z - road.z,
      isOut = Math.abs(x) > EDGE.x - r - 0.4 || Math.abs(z) > EDGE.z - r - 0.4,
      isOnRoad = Math.abs(across) < road.half + r + 0.5,
      isNearSite = sites.some((site) => distance(site, { x, z }) < APRON + r + gap - 0.05),
      // 첫 자리로 곧장 가는 길은 막지 않는다
      isInWay = [0, 0.25, 0.5, 0.75].some((share) => {
        const onX = start.x + (first.x - start.x) * share,
          onZ = start.z + (first.z - start.z) * share;
        return distance({ x: onX, z: onZ }, { x, z }) < r + 1.5;
      }),
      isTight = out.some((one) => distance(one, { x, z }) < one.r + r + 1.3);
    return !(isOut || isOnRoad || isNearSite || isInWay || isTight);
  };
  for (const site of sites)
    for (let tries = 0; tries < 80; tries += 1) {
      const r = 1.1,
        angle = between(rng, 0, 6.28),
        far = APRON + r + 0.4,
        x = site.x + Math.cos(angle) * far,
        z = site.z + Math.sin(angle) * far;
      if (!isFree(x, z, r, 0.4)) continue;
      out.push({ x, z, r });
      break;
    }
  for (let i = 0; i < PATCHES; i += 1) {
    const r = between(rng, 0.95, 1.45);
    for (let tries = 0; tries < 60; tries += 1) {
      const x = between(rng, -7.4, 7.4),
        z = between(rng, road.z, 9.6);
      if (!isFree(x, z, r, 0.5)) continue;
      out.push({ x, z, r });
      break;
    }
  }
  return out;
}

// 자리마다 당근·모자·목도리를 그 둘레의 눈 위에 놓는다. 첫 당근은 첫 자리로 가는 길 위에 있다
function layWears(rng: Rng, town: Omit<Town, "wears">): Wear[] {
  const out: Wear[] = [],
    { start, sites, road } = town,
    [first] = sites;
  const put = (kind: WearKind, x: number, z: number) => {
    const turn = between(rng, 0, 6.28);
    out.push({ id: out.length, kind, x, z, turn, isTaken: false });
  };
  for (const [i, site] of sites.entries())
    for (const kind of WEARS) {
      if (i === 0 && kind === "carrot") {
        const x = (start.x + first.x) / 2,
          z = start.z + (first.z - start.z) * 0.45;
        put(kind, x, z);
        continue;
      }
      for (let tries = 0; tries < 80; tries += 1) {
        const nearest = APRON + 1,
          farthest = APRON + 3.4,
          angle = between(rng, 0, 6.28),
          far = between(rng, nearest, farthest),
          x = site.x + Math.cos(angle) * far,
          z = site.z + Math.sin(angle) * far,
          across = z - road.z,
          isOut = Math.abs(x) > EDGE.x - 1.1 || Math.abs(z) > EDGE.z - 1.1,
          // 자리와 같은 쪽 마당에 둔다
          isOtherSide = Math.abs(across) < road.half + 0.8 || across * (site.z - road.z) < 0,
          isBare = isMelting({ ...town, wears: [] }, x, z),
          isNearSite = sites.some((one) => distance(one, { x, z }) < APRON + 0.6),
          isAtStart = distance(start, { x, z }) < 1.6,
          isTight = out.some((one) => distance(one, { x, z }) < 1.8);
        if (isOut || isOtherSide || isBare || isNearSite || isAtStart || isTight) continue;
        put(kind, x, z);
        break;
      }
    }
  return out;
}

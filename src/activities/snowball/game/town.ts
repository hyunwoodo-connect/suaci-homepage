import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";

import { SNOWMEN } from "../goal";
import { distance } from "./math";

// 동네의 배치: 판마다 눈사람 자리·찻길·나무와 차·주울 것·녹는 자리를 새로 놓는다.
// 물건 사이는 늘 가장 큰 눈덩이가 지날 만큼 벌어져 있다

/** 동네의 끝(가운데에서, m) */
export const EDGE = { x: 9, z: 11 } as const;

/** 땅 위의 자리 */
export interface Spot {
  x: number;
  z: number;
}

/** 부딪히는 것의 생김새 */
export type BlockKind = "tree" | "lamp" | "post" | "bench" | "car";

/** 부딪히는 것: 네모(half)를 r 만큼 둥글린 모양 */
export interface Block extends Spot {
  kind: BlockKind;
  halfX: number;
  halfZ: number;
  r: number;
  /** 차 지붕의 눈이 아직 있다 */
  hasSnow: boolean;
}

/** 녹는 자리 — 해가 드는 데, 김이 나는 맨홀 */
export interface Sunny extends Spot {
  r: number;
  kind: "sun" | "steam";
}

/** 눈덩이에 붙는 것의 크기: 작은 것 · 중간 · 큰 것 */
export type ThingSize = 0 | 1 | 2;
/** 붙는 것 */
export const THINGS = [
  ["mitten", "hat", "bag"],
  ["shovel", "bucket"],
  ["bike", "sled"],
] as const;
/** 붙는 것의 이름 */
export type ThingKind = (typeof THINGS)[number][number];

/** 길에 놓인 것 */
export interface Thing extends Spot {
  id: number;
  kind: ThingKind;
  size: ThingSize;
  turn: number;
  isTaken: boolean;
}

/** 눈사람 하나가 바라는 크기 */
export interface Wish {
  part: "body" | "head";
  /** 바라는 반지름(m) */
  r: number;
}

/** 눈사람 자리 */
export interface Site extends Spot {
  /** 처음부터 놓인 몸통의 반지름. 없으면 0 */
  ready: number;
  wishes: readonly Wish[];
}

/** 동네 하나 */
export interface Town {
  /** 출발하는 자리 */
  start: Spot;
  sites: readonly Site[];
  road: { z: number; half: number };
  blocks: readonly Block[];
  sunny: readonly Sunny[];
  things: readonly Thing[];
}

/** 눈사람 자리 둘레에 비워 두는 거리 · 물건 사이를 벌리는 거리(m) */
const CLEAR = 3.3,
  GAP = 2.7;
const NW: Spot = { x: -5.4, z: -7.2 },
  NE: Spot = { x: 5.4, z: -7.2 },
  SW: Spot = { x: -5.4, z: 4.6 },
  SE: Spot = { x: 5.4, z: 4.6 },
  TOP: Spot = { x: 0, z: -6.8 };
/** 눈사람 자리 셋의 차례 — 첫 자리는 늘 뒤쪽이라 출발하면 화면 위에 보이고, 자리 사이는 어느 판이나 비슷하게 멀다 */
const TRIOS: readonly (readonly Spot[])[] = [
  [NW, SW, SE],
  [NE, SE, SW],
  [TOP, SW, SE],
  [TOP, SE, SW],
];
const SHAPE: Record<BlockKind, { halfX: number; halfZ: number; r: number }> = {
  tree: { halfX: 0, halfZ: 0, r: 0.78 },
  lamp: { halfX: 0, halfZ: 0, r: 0.36 },
  post: { halfX: 0.1, halfZ: 0.05, r: 0.36 },
  bench: { halfX: 0.55, halfZ: 0.1, r: 0.36 },
  car: { halfX: 0.75, halfZ: 0.25, r: 0.52 },
};
/** 놓는 차례: 뒤로 갈수록 자리가 없으면 빠져도 되는 것 */
const BLOCKS: readonly BlockKind[] = [
  "car",
  "tree",
  "tree",
  "car",
  "lamp",
  "bench",
  "tree",
  "post",
  "tree",
  "lamp",
];
const COUNTS = [9, 5, 4] as const;

/** 동네를 새로 놓는다 */
export function layTown(rng: Rng): Town {
  const road = { z: between(rng, -1.6, 0.6), half: 1.35 },
    sites = laySites(rng),
    start = startBy(sites[0]),
    blocks = layBlocks(rng, sites, start, road),
    sunny = laySunny(rng, sites, start, blocks, road),
    things = layThings(rng, sites, start, blocks, sunny, road);
  return { start, sites, road, blocks, sunny, things };
}

/** 그 자리에서 물건 겉까지의 거리(안이면 음수) */
export function blockGap(block: Block, x: number, z: number): number {
  const acrossX = x - block.x,
    acrossZ = z - block.z,
    dx = Math.abs(acrossX) - block.halfX,
    dz = Math.abs(acrossZ) - block.halfZ,
    outX = Math.max(0, dx),
    outZ = Math.max(0, dz);
  return Math.hypot(outX, outZ) - block.r;
}

/* ─── 내부 ─────────────────────────── */

function between(rng: Rng, from: number, to: number): number {
  return from + (to - from) * rng();
}

// 첫 눈사람 자리가 첫 화면 위쪽에 보이는 데에 선다
function startBy(first: Site): Spot {
  return { x: first.x * 0.82, z: first.z + 4.4 };
}

// 자리 셋과 저마다 바라는 크기: 뒤의 눈사람일수록 크다
function laySites(rng: Rng): Site[] {
  const roll = rng() * TRIOS.length,
    trio = TRIOS[Math.floor(roll)],
    picked = trio.map((one) => ({
      x: one.x + between(rng, -0.7, 0.7),
      z: one.z + between(rng, -0.6, 0.6),
    }));
  const firstHead = between(rng, 0.55, 0.59),
    middleBody = between(rng, 0.8, 0.88),
    middleHead = between(rng, 0.6, 0.68),
    lastBody = between(rng, 0.86, 0.94),
    lastHead = between(rng, 0.62, 0.69);
  const plans: { ready: number; wishes: Wish[] }[] = [
    { ready: 0.86, wishes: [{ part: "head", r: firstHead }] },
    {
      ready: 0,
      wishes: [
        { part: "body", r: middleBody },
        { part: "head", r: middleHead },
      ],
    },
    {
      ready: 0,
      wishes: [
        { part: "body", r: lastBody },
        { part: "head", r: lastHead },
      ],
    },
  ];
  return plans.map((plan, i) => ({ ...picked[i], ...plan }));
}

// 자리에서 다음 자리로 가는 곧은 길에서 떨어진 거리 — 길목이 막힌 판만 오래 걸리지 않게 비워 둔다
function gapToWay(sites: readonly Site[], spot: Spot): number {
  let nearest = Infinity;
  for (let i = 1; i < sites.length; i += 1) {
    const from = sites[i - 1],
      to = sites[i],
      dx = to.x - from.x,
      dz = to.z - from.z,
      along = ((spot.x - from.x) * dx + (spot.z - from.z) * dz) / (dx * dx + dz * dz),
      share = clamp(along, 0, 1),
      foot = { x: from.x + dx * share, z: from.z + dz * share },
      gap = distance(spot, foot);
    nearest = Math.min(nearest, gap);
  }
  return nearest;
}

function layBlocks(rng: Rng, sites: readonly Site[], start: Spot, road: Town["road"]): Block[] {
  const blocks: Block[] = [];
  for (const kind of BLOCKS) {
    const shape = SHAPE[kind],
      long = shape.halfX + shape.r;
    for (let tries = 0; tries < 60; tries += 1) {
      const wide = EDGE.x - long - 2.4,
        deep = EDGE.z - shape.r - 2.4,
        x = between(rng, -wide, wide),
        z = between(rng, -deep, deep);
      const across = z - road.z,
        isOnRoad = Math.abs(across) < road.half + shape.halfZ + shape.r + 0.3,
        isNearSite = sites.some((site) => distance(site, { x, z }) < CLEAR + long),
        isAtStart = distance(start, { x, z }) < 2.4 + long,
        // 끝 장면에 누울 자리 앞은 비워 둔다
        last = sites[SNOWMEN - 1],
        aside = x - last.x,
        isInFront = Math.abs(aside) < 2.6 + long && z > last.z && z < last.z + 6,
        isInWay = gapToWay(sites, { x, z }) < long + 0.9,
        isTight = blocks.some((one) => distance(one, { x, z }) < one.halfX + one.r + long + GAP);
      if (isOnRoad || isNearSite || isAtStart || isInFront || isInWay || isTight) continue;
      blocks.push({ kind, x, z, ...shape, hasSnow: kind === "car" });
      break;
    }
  }
  return blocks;
}

function laySunny(
  rng: Rng,
  sites: readonly Site[],
  start: Spot,
  blocks: readonly Block[],
  road: Town["road"],
): Sunny[] {
  const out: Sunny[] = [];
  const kinds = ["sun", "sun", "sun", "steam", "steam"] as const;
  for (const kind of kinds) {
    const r = kind === "sun" ? between(rng, 1.15, 1.6) : 0.62;
    for (let tries = 0; tries < 60; tries += 1) {
      const x = between(rng, -7.2, 7.2),
        z = kind === "steam" ? road.z : between(rng, -9.2, 9.2);
      const across = z - road.z,
        isOnRoad = kind === "sun" && Math.abs(across) < road.half + r,
        isNearSite = sites.some((site) => distance(site, { x, z }) < 2.6 + r),
        isAtStart = distance(start, { x, z }) < 1.6 + r,
        isInWay = kind === "sun" && gapToWay(sites, { x, z }) < r + 0.6,
        isUnder = blocks.some((one) => blockGap(one, x, z) < r * 0.7),
        isTight = out.some((one) => distance(one, { x, z }) < one.r + r + 1.5);
      if (isOnRoad || isNearSite || isAtStart || isInWay || isUnder || isTight) continue;
      out.push({ x, z, r, kind });
      break;
    }
  }
  return out;
}

function layThings(
  rng: Rng,
  sites: readonly Site[],
  start: Spot,
  blocks: readonly Block[],
  sunny: readonly Sunny[],
  road: Town["road"],
): Thing[] {
  const out: Thing[] = [];
  const sizes: readonly ThingSize[] = [2, 1, 0];
  for (const size of sizes)
    for (let i = 0; i < COUNTS[size]; i += 1)
      for (let tries = 0; tries < 60; tries += 1) {
        const x = between(rng, -7.9, 7.9),
          z = between(rng, -9.9, 9.9);
        const across = z - road.z,
          isOnRoad = Math.abs(across) < road.half + 0.5,
          isNearSite = sites.some((site) => distance(site, { x, z }) < 2.6),
          isAtStart = distance(start, { x, z }) < 1.4,
          isUnder = blocks.some((one) => blockGap(one, x, z) < 0.9),
          isMelted = sunny.some((one) => distance(one, { x, z }) < one.r + 0.4),
          isTight = out.some((one) => distance(one, { x, z }) < 1.7);
        if (isOnRoad || isNearSite || isAtStart || isUnder || isMelted || isTight) continue;
        const kinds = THINGS[size],
          kind = kinds[i % kinds.length],
          turn = between(rng, 0, 6.28);
        out.push({ id: out.length, kind, size, x, z, turn, isTaken: false });
        break;
      }
  return out;
}

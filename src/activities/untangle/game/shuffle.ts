import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";

import type { Point } from "./geometry";
import { countCrossings } from "./geometry";
import type { Knot } from "./knots";
import { gapOf } from "./maths";
import { BEAD_GAP, EDGE_PAD, HALF_H, HALF_W } from "./rules";

// 줄을 섞는다: 풀린 모양에서 구슬 몇 개를 멀리 던져 놓는다. 던진 구슬만 제자리로 돌리면 풀리므로 반드시 풀 수 있고,
// 던진 수(knot.moves)보다 적게 돌려서는 안 풀리는 배치만 내놓는다 — 판마다 어려움이 같다

/** 섞인 구슬이 제자리에서 떨어져 있어야 하는 거리 · 다른 구슬과 떨어져 있어야 하는 거리(손가락으로 따로 집히게) */
const FAR = 0.36,
  SPREAD = 0.2;
/** 구슬이 남의 줄에 이만큼 가까우면 겹쳤는지 헷갈린다 — 그런 배치는 버린다 */
const MUDDLE = 0.05;
/** 풀린 모양을 판마다 조금씩 흩는 폭 */
const JITTER = 0.02;
const TRIES = 600,
  THROWS = 40;

/** 씨앗에서 늘 같은 차례의 수를 낸다 */
export function seeded(seed: number): Rng {
  let state = seed >>> 0 || 7;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 이번 판의 풀린 모양: 그려 둔 모양을 좌우로 뒤집거나 조금 흩는다(겹치게 되면 그려 둔 대로) */
export function layOut(knot: Knot, rand: Rng): Point[] {
  const flip = rand() < 0.5 ? -1 : 1;
  const homes = knot.homes.map(({ x, y }) => ({
    x: x * flip + (rand() * 2 - 1) * JITTER,
    y: y + (rand() * 2 - 1) * JITTER,
  }));
  if (countCrossings(homes, knot.cords) === 0) return homes;
  return knot.homes.map(({ x, y }) => ({ x, y }));
}

/** 풀린 모양(homes)을 섞은 자리들. 딱 knot.moves 개를 제자리로 돌려야 풀린다 */
export function tangle(knot: Knot, homes: readonly Point[], rand: Rng): Point[] {
  const free = freeBeads(knot);
  let spare: Point[] | null = null;
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const spots = homes.map(({ x, y }) => ({ x, y }));
    const thrown = pickSome(free, knot.moves, rand);
    if (!thrown.every((bead) => throwBead(spots, bead, homes[bead], rand))) continue;
    const pairs = countCrossings(spots, knot.cords);
    if (pairs === 0) continue;
    spare = spare ?? spots;
    const most = knot.moves * 2 + 2;
    if (pairs < knot.moves || pairs > most || isMuddled(knot, spots)) continue;
    if (fewestToRestore(knot, homes, spots).length === knot.moves) return spots;
  }
  // 여기까지 오는 일은 없다(shuffle.test 가 지킨다) — 그래도 꼬인 줄은 내놓는다
  return spare ?? homes.map(({ x, y }) => ({ x, y }));
}

/** 제자리(homes)로 돌려놓으면 다 풀리는 가장 작은 구슬 묶음. 이미 풀렸으면 빈 묶음 */
export function fewestToRestore(
  knot: Knot,
  homes: readonly Point[],
  spots: readonly Point[],
): number[] {
  const astray = freeBeads(knot).filter((bead) => isAstray(spots[bead], homes[bead]));
  const trial = spots.slice();
  for (let size = 0; size <= astray.length; size += 1) {
    for (let mask = 0; mask < 1 << astray.length; mask += 1) {
      if (bitCount(mask) !== size) continue;
      astray.forEach((bead, i) => {
        trial[bead] = mask & (1 << i) ? homes[bead] : spots[bead];
      });
      if (countCrossings(trial, knot.cords) > 0) continue;
      return astray.filter((_, i) => mask & (1 << i));
    }
  }
  return astray;
}

/** 고양이가 구슬을 most 개까지 쳐서 줄이 더 겹치게 한다(skip 은 손에 든 구슬). 친 구슬의 번호들 — spots 를 고친다 */
export function swat(knot: Knot, spots: Point[], skip: number, most: number, rand: Rng): number[] {
  const free = freeBeads(knot).filter((bead) => bead !== skip);
  const struck: number[] = [];
  for (const bead of pickSome(free, free.length, rand)) {
    if (struck.length === most) break;
    const before = countCrossings(spots, knot.cords),
      was = spots[bead];
    for (let attempt = 0; attempt < THROWS; attempt += 1) {
      spots[bead] = { x: was.x, y: was.y };
      const isThrown = throwBead(spots, bead, was, rand),
        isWorse = countCrossings(spots, knot.cords) > before;
      if (isThrown && isWorse) break;
      spots[bead] = was;
    }
    if (spots[bead] !== was) struck.push(bead);
  }
  return struck;
}

/** 구슬을 놓을 자리: 다른 구슬과 겹치면 가장 가까운 빈자리로 밀어낸다(spots[bead] 를 고친다) */
export function settle(spots: readonly Point[], bead: number) {
  const spot = spots[bead],
    wide = HALF_W - EDGE_PAD,
    deep = HALF_H - EDGE_PAD;
  for (let pass = 0; pass < 6; pass += 1) {
    let isMoved = false;
    spots.forEach((other, i) => {
      if (i === bead) return;
      const dx = spot.x - other.x,
        dy = spot.y - other.y,
        gap = Math.hypot(dx, dy);
      if (gap >= BEAD_GAP) return;
      // 꼭 겹쳐 놓였으면 판의 가운데 쪽으로 민다
      const awayX = gap > 1e-4 ? dx / gap : -Math.sign(other.x) || 1,
        awayY = gap > 1e-4 ? dy / gap : 0;
      spot.x = other.x + awayX * (BEAD_GAP + 0.002);
      spot.y = other.y + awayY * (BEAD_GAP + 0.002);
      isMoved = true;
    });
    spot.x = clamp(spot.x, -wide, wide);
    spot.y = clamp(spot.y, -deep, deep);
    if (!isMoved) return;
  }
}

/* ─── 내부 ─────────────────────────── */

function freeBeads(knot: Knot): number[] {
  return knot.homes.map((_, i) => i).filter((i) => !knot.pins.includes(i));
}

function isAstray(spot: Point, home: Point): boolean {
  return gapOf(spot.x, spot.y, home.x, home.y) > 1e-6;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest > 0; rest >>= 1) count += rest & 1;
  return count;
}

// 앞에서부터 count 개를 무작위로 고른다(차례도 섞인다)
function pickSome(from: readonly number[], count: number, rand: Rng): number[] {
  const pool = from.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const roll = rand() * (i + 1),
      j = Math.floor(roll);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

// 구슬 하나를 from 에서 멀고 다른 구슬과도 떨어진 빈자리로 던진다. 자리를 못 찾으면 false
function throwBead(spots: Point[], bead: number, from: Point, rand: Rng): boolean {
  const wide = HALF_W - EDGE_PAD,
    deep = HALF_H - EDGE_PAD;
  for (let attempt = 0; attempt < THROWS; attempt += 1) {
    const x = (rand() * 2 - 1) * wide,
      y = (rand() * 2 - 1) * deep;
    if (gapOf(x, y, from.x, from.y) < FAR) continue;
    const isCrowded = spots.some(
      (other, i) => i !== bead && gapOf(x, y, other.x, other.y) < SPREAD,
    );
    if (isCrowded) continue;
    spots[bead] = { x, y };
    return true;
  }
  return false;
}

/** 구슬이 제 것이 아닌 줄 바로 옆에 놓였나 */
export function isMuddled(knot: Knot, spots: readonly Point[]): boolean {
  return spots.some((spot, bead) =>
    knot.cords.some(
      ([a, b]) => a !== bead && b !== bead && distanceToCord(spot, spots[a], spots[b]) < MUDDLE,
    ),
  );
}

function distanceToCord(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    long = dx * dx + dy * dy;
  const raw = long > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / long : 0,
    low = Math.max(0, raw),
    along = Math.min(1, low);
  const nearX = a.x + dx * along,
    nearY = a.y + dy * along;
  return gapOf(p.x, p.y, nearX, nearY);
}

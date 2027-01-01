import type { Rng } from "@/lib/game-kit/random";

// 바닥에 흩어진 양말의 자리 셈(화면을 모른다). 양말은 ㄴ 모양이라 둥근 판 셋으로 어림하고,
// 위에 겹친 양말에 얼마나 가렸는지는 양말 위의 점 일곱 개로 센다 — 새 양말은 밑의 것이 너무 묻히지 않는 자리에만 떨어진다

/** 바닥에 누운 양말의 길이(m) — 폰에서도 무늬가 읽히게 진짜보다 훨씬 크다 */
export const SOCK_SIZE = 0.66;
/** 양말을 흩는 바닥(러그 위)의 범위(m) */
export const FIELD = { left: -1.14, right: 1.14, back: -0.3, front: 2.8 } as const;

/** 바닥에 누운 모양: 가운데의 자리, 돌아간 각(라디안), 좌우로 뒤집혔나 */
export interface Lie {
  x: number;
  z: number;
  turn: number;
  isMirrored: boolean;
}

/** 바닥의 둥근 판: 가운데와 반지름(m) */
export interface Disc {
  x: number;
  z: number;
  reach: number;
}

/** 양말을 어림한 판 셋(양말 틀, 길이에 대한 비): 목 · 뒤꿈치 · 발끝 — [발끝 쪽, 발바닥 쪽, 반지름] */
const DISCS: readonly (readonly [number, number, number])[] = [
  [-0.21, -0.27, 0.21],
  [-0.2, 0.22, 0.23],
  [0.26, 0.27, 0.21],
];
/** 가렸는지 세는 점들(양말 틀): 목에서 뒤꿈치를 돌아 발끝까지 */
const DOTS: readonly (readonly [number, number])[] = [
  [-0.21, -0.42],
  [-0.21, -0.2],
  [-0.21, 0.03],
  [-0.24, 0.27],
  [0, 0.27],
  [0.24, 0.27],
  [0.44, 0.27],
];
/** 양말 하나의 점의 수 */
export const DOT_COUNT = DOTS.length;
/** 새 자리를 찾아보는 횟수 */
const TRIES = 40;
/** 쌓인 높이는 여기까지 센다 */
const DEEPEST = 3;
const FULL_TURN = Math.PI * 2;

/** 양말 틀의 점(along: 발끝 쪽, across: 발바닥 쪽 — 길이에 대한 비)이 바닥의 어디인가 */
export function floorOf(lie: Lie, along: number, across: number): [number, number] {
  const side = lie.isMirrored ? -1 : 1,
    x = along * side * SOCK_SIZE,
    z = across * SOCK_SIZE,
    sine = Math.sin(lie.turn),
    cosine = Math.cos(lie.turn);
  return [lie.x + x * cosine + z * sine, lie.z - x * sine + z * cosine];
}

/** 그 양말이 바닥의 그 점을 덮나 */
export function covers(lie: Lie, x: number, z: number): boolean {
  return discsOf(lie).some((disc) => Math.hypot(disc.x - x, disc.z - z) < disc.reach);
}

/** 그 양말의 점 가운데 위의 양말들(uppers)과 막는 것(blocks — 눌러앉은 고양이)에 안 가린 점들 */
export function openDots(
  lie: Lie,
  uppers: readonly Lie[],
  blocks: readonly Disc[] = [],
): [number, number][] {
  const lids = [...uppers.flatMap((upper) => discsOf(upper)), ...blocks];
  return DOTS.map(([along, across]) => floorOf(lie, along, across)).filter(
    ([x, z]) => !lids.some((lid) => Math.hypot(lid.x - x, lid.z - z) < lid.reach),
  );
}

/** 두 양말이 겹쳤나 */
export function overlaps(one: Lie, other: Lie): boolean {
  const mine = discsOf(one),
    theirs = discsOf(other);
  return mine.some((a) => theirs.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < a.reach + b.reach));
}

/** 밑에서부터 차례로 놓인 양말들이 저마다 몇 겹 위에 얹혔나(바닥이 0) */
export function depthsOf(laid: readonly Lie[]): number[] {
  const depths: number[] = [];
  laid.forEach((lie, order) => {
    const under = laid.slice(0, order),
      below = under.map((lower, at) => (overlaps(lie, lower) ? depths[at] + 1 : 0)),
      depth = Math.max(0, ...below),
      capped = depth > DEEPEST ? DEEPEST : depth;
    depths.push(capped);
  });
  return depths;
}

/** 새 양말이 떨어질 자리: 밑에서부터 놓인 양말들(laid)이 저마다 least 개의 점은 보이게 남는 곳. 끝내 없으면 가장 덜 가리는 곳 */
export function findLie(rng: Rng, laid: readonly Lie[], least: number): Lie {
  let best = randomLie(rng),
    bestOpen = -1;
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const lie = attempt === 0 ? best : randomLie(rng),
      open = fewestOpen(laid, lie);
    if (open >= least) return lie;
    if (open <= bestOpen) continue;
    best = lie;
    bestOpen = open;
  }
  return best;
}

/** 처음 놓는 양말들의 자리: 가로 셋 · 세로 셋의 칸에 하나씩(한가운데는 비운다) — 넓게 흩어져 거의 겹치지 않는다 */
export function openingLies(rng: Rng): Lie[] {
  const wide = (FIELD.right - FIELD.left) / 3,
    deep = (FIELD.front - FIELD.back) / 3,
    lies: Lie[] = [];
  for (let row = 0; row < 3; row += 1)
    for (let column = 0; column < 3; column += 1) {
      if (row === 1 && column === 1) continue;
      const x = FIELD.left + (column + 0.5) * wide + (rng() - 0.5) * 0.12,
        z = FIELD.back + (row + 0.5) * deep + (rng() - 0.5) * 0.12;
      const lie: Lie = { x, z, turn: rng() * FULL_TURN, isMirrored: rng() < 0.5 };
      lies.push(lie);
    }
  return lies;
}

/* ─── 내부 ─────────────────────────── */

function discsOf(lie: Lie): Disc[] {
  return DISCS.map(([along, across, reach]) => {
    const [x, z] = floorOf(lie, along, across);
    return { x, z, reach: reach * SOCK_SIZE };
  });
}

function randomLie(rng: Rng): Lie {
  const x = FIELD.left + rng() * (FIELD.right - FIELD.left),
    z = FIELD.back + rng() * (FIELD.front - FIELD.back);
  return { x, z, turn: rng() * FULL_TURN, isMirrored: rng() < 0.5 };
}

// 그 자리에 새 양말을 얹으면 가장 많이 묻히는 양말에 남는 점의 수
function fewestOpen(laid: readonly Lie[], added: Lie): number {
  let fewest = DOT_COUNT;
  laid.forEach((lie, order) => {
    if (!overlaps(lie, added)) return;
    const next = order + 1,
      above = laid.slice(next),
      uppers = [...above, added],
      open = openDots(lie, uppers).length;
    if (open < fewest) fewest = open;
  });
  return fewest;
}

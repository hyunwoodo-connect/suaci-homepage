// 판 캐기: 마구 놓은 층 가운데 "최소 수가 딱 N"인 것만 고른다. pool.ts 의 판은 이것으로 캤다.
// 돌리기: pnpm dlx vite-node src/activities/first-out/game/testing/mine.ts <층 0|1|2|3> <몇 개> [씨앗]
import type { Board, Car, Cell } from "../board";
import { occupancy, reachOf, SIZE, slide, writeBoard, isOut } from "../board";
import { solve } from "../solver";
import { greedyHand, rushRate } from "./hands";

interface Spec {
  moves: number;
  cars: number;
  trucks: number;
  pillars: number;
  movers: number;
  flail: readonly [number, number];
  pushes: number | null;
  rush: number;
}

/** 생각 없는 손이 밀기 안에 빼는 비율의 위 끝: 지하 2층 · 지하 1층 */
export const RUSH = [0.025, 0.004] as const;

/**
 * 층마다 캐는 조건: 최소 수 · 차(2칸) 수 · 트럭(3칸) 수 · 기둥 수 · 풀이에서 움직이는 차의 수(적어도) ·
 * 마구 미는 손의 수(가운데값)의 범위 · 전화가 오기 전까지의 밀기와, 생각 없는 손이 그 안에 빼는 비율의 위 끝.
 * 넷째는 깬 적이 있는 사람의 첫 층(4수)
 */
export const SPECS: readonly Spec[] = [
  { moves: 3, cars: 5, trucks: 0, pillars: 0, movers: 3, flail: [35, 60], pushes: null, rush: 1 },
  {
    moves: 6,
    cars: 5,
    trucks: 3,
    pillars: 0,
    movers: 6,
    flail: [500, 1500],
    pushes: 12,
    rush: RUSH[0],
  },
  {
    moves: 9,
    cars: 6,
    trucks: 3,
    pillars: 2,
    movers: 7,
    flail: [800, 2000],
    pushes: 18,
    rush: RUSH[1],
  },
  { moves: 4, cars: 6, trucks: 0, pillars: 0, movers: 4, flail: [60, 250], pushes: null, rush: 1 },
];

/** 씨앗으로 도는 난수(mulberry32) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HERO_LANE = 2;

function scatter(spec: Spec, random: () => number): Board | null {
  const pick = (n: number) => Math.floor(random() * n);
  const cars: Car[] = [{ axis: "y", lane: HERO_LANE, at: 4, length: 2 }];
  const pillars: Cell[] = [];
  for (let k = 0; k < spec.pillars; k += 1) {
    const cell = { x: pick(SIZE), y: pick(SIZE) };
    // 내 차의 길에는 기둥을 세우지 않는다(못 나간다)
    if (cell.x === HERO_LANE) return null;
    pillars.push(cell);
  }
  const lengths = [...Array(spec.cars - 1).fill(2), ...Array(spec.trucks).fill(3)];
  for (const length of lengths) {
    let placed = false;
    for (let tries = 0; tries < 40 && !placed; tries += 1) {
      const axis = random() < 0.5 ? "x" : "y";
      const car: Car = { axis, lane: pick(SIZE), at: pick(SIZE - length + 1), length };
      // 내 차의 줄에 세로로 선 차는 영영 못 비킨다
      if (axis === "y" && car.lane === HERO_LANE) continue;
      if (occupancy({ cars: [...cars, car], pillars })) {
        cars.push(car);
        placed = true;
      }
    }
    if (!placed) return null;
  }
  const board = { cars, pillars };
  return occupancy(board) ? board : null;
}

/** 마구 미는 손이 몇 수 만에 빼나(가운데값) — 막 밀어도 쉽게 풀리는 판을 거른다 */
export function flailMedian(board: Board, random: () => number, runs = 101, cap = 2000): number {
  const counts: number[] = [];
  for (let run = 0; run < runs; run += 1) {
    let now = board,
      count = 0;
    while (!isOut(now) && count < cap) {
      const car = Math.floor(random() * now.cars.length),
        reach = reachOf(now, car),
        to = reach.min + Math.floor(random() * (reach.max - reach.min + 1));
      const after = slide(now, { car, to });
      if (after !== now) count += 1;
      now = after;
    }
    counts.push(count);
  }
  counts.sort((a, b) => a - b);
  return counts[(runs - 1) / 2];
}

/** 생각 없는 손이 이 판을 밀기 안에 너무 자주 빼나. 먼저 적게 돌려 걸러 내고, 남은 것만 많이 돌린다 */
function isRushed(board: Board, spec: Spec, random: () => number): boolean {
  if (spec.pushes === null) return false;
  const rough = rushRate(board, greedyHand, spec.pushes, 300, random);
  if (rough > spec.rush * 2.5) return true;
  return rushRate(board, greedyHand, spec.pushes, 4000, random) > spec.rush;
}

/** 조건에 맞는 판을 want 개 캔다(글자로) */
export function mine(level: number, want: number, seed: number, maxTries = 400000): string[] {
  const random = seeded(seed),
    spec = SPECS[level],
    found: string[] = [];
  for (let tries = 0; found.length < want && tries < maxTries; tries += 1) {
    const board = scatter(spec, random);
    if (!board) continue;
    const moves = solve(board);
    if (!moves || moves.length !== spec.moves) continue;
    const movers = new Set(moves.map((move) => move.car)).size;
    // 싼 것부터 거른다 — 마구 미는 손의 가운데값이 가장 오래 걸린다
    if (movers < spec.movers || isRushed(board, spec, random)) continue;
    const flail = flailMedian(board, random);
    if (flail < spec.flail[0] || flail > spec.flail[1]) continue;
    found.push(writeBoard(board));
  }
  return found;
}

function main() {
  const level = Number(process.argv[2] ?? 0),
    want = Number(process.argv[3] ?? 10),
    seed = Number(process.argv[4] ?? 1);
  for (const text of mine(level, want, seed)) console.log(`    "${text}",`);
}

if (process.argv[1]?.includes("mine")) main();

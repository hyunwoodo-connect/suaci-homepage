// 판 캐기: 마구 놓은 주차장 가운데 "최소 수가 딱 N"이고 마구 밀어서는 오래 걸리는 것만 고른다. pool.ts 의 판은 이것으로 캤다.
// 돌리기: pnpm dlx vite-node src/activities/first-out/game/testing/mine.ts <날 0..5> <몇 개> [씨앗]
import type { Board, Car, Cell } from "../board";
import { occupancy, SIZE, slide, writeBoard } from "../board";
import { rollIn } from "../roll";
import { solve } from "../solver";

import type { Hand } from "./hands";
import { greedyHand, mashSeconds, openHand } from "./hands";

interface Spec {
  moves: number;
  cars: number;
  trucks: number;
  pillars: number;
  movers: number;
  /** 마구 미는 손이 빼는 데 걸리는 시간(초, 가운데값)의 범위 */
  mash: readonly [number, number];
  /** 빈 데로만 미는 손(엉덩방아 없이 아무렇게나)이 걸리는 시간(초, 가운데값)의 아래 끝 */
  open: number;
  /** 풀이대로 밀면 길이 뚫린 순간 굴러올 차가 있어야 하나(금요일) */
  rolls: boolean;
}

/**
 * 날마다 캐는 조건: 최소 수 · 차(2칸) 수 · 버스(3칸) 수 · 기둥 수 · 풀이에서 움직이는 차의 수(적어도) ·
 * 마구 미는 손이 걸리는 시간. 여섯째는 깬 적이 있는 사람의 월요일(3수)
 */
export const SPECS: readonly Spec[] = [
  { moves: 2, cars: 4, trucks: 0, pillars: 0, movers: 2, mash: [3, 40], open: 0, rolls: false },
  { moves: 3, cars: 5, trucks: 1, pillars: 0, movers: 3, mash: [18, 90], open: 8, rolls: false },
  { moves: 4, cars: 6, trucks: 1, pillars: 0, movers: 4, mash: [35, 200], open: 28, rolls: false },
  { moves: 4, cars: 6, trucks: 2, pillars: 1, movers: 4, mash: [50, 300], open: 40, rolls: false },
  { moves: 4, cars: 7, trucks: 2, pillars: 2, movers: 4, mash: [50, 300], open: 40, rolls: true },
  { moves: 3, cars: 5, trucks: 0, pillars: 0, movers: 3, mash: [8, 60], open: 4, rolls: false },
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

/** 마구 미는 손이 이 판을 빼는 데 걸리는 시간(초)의 가운데값 */
export function mashMedian(
  board: Board,
  random: () => number,
  hand: Hand = greedyHand,
  runs = 61,
): number {
  const times: number[] = [];
  for (let run = 0; run < runs; run += 1) times.push(mashSeconds(board, random, hand));
  times.sort((a, b) => a - b);
  return times[(runs - 1) / 2];
}

// 풀이대로 밀다가 길이 뚫린 순간 굴러올 차가 있나
function rollsOnWay(board: Board): boolean {
  const way = solve(board) ?? [];
  let now = board;
  for (const move of way.slice(0, -1)) now = slide(now, move);
  const last = way.at(-2);
  return last !== undefined && rollIn(now, last.car) !== null;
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
    if (movers < spec.movers) continue;
    if (spec.rolls && !rollsOnWay(board)) continue;
    const mash = mashMedian(board, random);
    if (mash < spec.mash[0] || mash > spec.mash[1]) continue;
    if (mashMedian(board, random, openHand) < spec.open) continue;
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

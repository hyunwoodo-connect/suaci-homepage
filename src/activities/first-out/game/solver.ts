import type { Board, Move } from "./board";
import { EMPTY, MINE, occupancy, SIZE } from "./board";

// 풀이 탐색(너비 우선). 민 차는 막히는 데까지 굴러간다 — 한 번 미는 것이 한 수, 가장 적은 수의 풀이를 찾는다.
// 판을 고를 때(풀리는 판만, 날마다 같은 수)와 막힌 손에게 다음 한 수를 짚어 줄 때 쓴다

/**
 * 가장 적은 수로 내 차를 빼는 순서. 이미 빠졌으면 빈 목록, 풀 수 없으면 null.
 * within 을 주면 그 수 안에 풀리는 것만 찾는다(더 깊으면 null) — 깊은 데까지 뒤지지 않아 빠르다
 */
export function solve(board: Board, within = Infinity): Move[] | null {
  const walls = occupancy({ cars: [], pillars: board.pillars });
  if (!walls || !occupancy(board)) return null;
  const lot = { board, walls };
  const start = board.cars.map((car) => car.at),
    startKey = keyOf(start);
  // 온 길: 자리 → (앞 자리, 거기서 둔 수)
  const from = new Map<number, Step | null>([[startKey, null]]);
  let wave: number[][] = [start];
  for (let depth = 0; wave.length > 0 && depth <= within; depth += 1) {
    const next: number[][] = [];
    for (const spots of wave) {
      const key = keyOf(spots);
      if (spots[MINE] === 0) return trace(from, key);
      for (const move of movesFrom(lot, spots)) {
        const after = spots.slice();
        after[move.car] = move.to;
        const afterKey = keyOf(after);
        if (from.has(afterKey)) continue;
        from.set(afterKey, { key, move });
        next.push(after);
      }
    }
    wave = next;
  }
  return null;
}

/** 내 차를 빼기까지 남은 가장 적은 수. 풀 수 없으면 null */
export function movesLeft(board: Board): number | null {
  const moves = solve(board);
  return moves ? moves.length : null;
}

/* ─── 내부 ─────────────────────────── */

interface Step {
  key: number;
  move: Move;
}

interface Lot {
  board: Board;
  walls: Int8Array;
}

// 차들의 자리를 수 하나로(6진법) — 차가 스무 대여도 2^53 안이다
function keyOf(spots: readonly number[]): number {
  let key = 0;
  for (const at of spots) key = key * SIZE + at;
  return key;
}

function trace(from: Map<number, Step | null>, end: number): Move[] {
  const moves: Move[] = [];
  let step = from.get(end);
  while (step) {
    moves.push(step.move);
    step = from.get(step.key);
  }
  return moves.reverse();
}

// 이 자리에서 둘 수 있는 모든 수
function movesFrom(lot: Lot, spots: readonly number[]): Move[] {
  const { cars } = lot.board,
    grid = lot.walls.slice();
  const spotOf = (index: number, along: number) =>
    cars[index].axis === "x" ? cars[index].lane * SIZE + along : along * SIZE + cars[index].lane;
  for (const [index, car] of cars.entries())
    for (let k = 0; k < car.length; k += 1) {
      const along = spots[index] + k;
      grid[spotOf(index, along)] = index;
    }
  const isFree = (index: number, along: number) =>
    along >= 0 && along < SIZE && grid[spotOf(index, along)] === EMPTY;
  const moves: Move[] = [];
  for (const [index, car] of cars.entries()) {
    // 머리 쪽 끝까지, 그다음 꼬리 쪽 끝까지(tail 은 꼬리 뒤칸)
    let head = spots[index],
      tail = spots[index] + car.length;
    let before = head - 1;
    while (isFree(index, before)) before -= 1;
    head = before + 1;
    while (isFree(index, tail)) tail += 1;
    if (head !== spots[index]) moves.push({ car: index, to: head });
    const end = tail - car.length;
    if (end !== spots[index]) moves.push({ car: index, to: end });
  }
  return moves;
}

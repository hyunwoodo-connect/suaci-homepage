import type { Board } from "./board";
import { MINE, reachOf, slide } from "./board";

// 굴러옴: 마지막 층에서 길이 뚫린 바로 그 순간, 사이드를 풀어 둔 차 한 대가 굴러와 내 차의 줄을 다시 막는다.
// 새 차를 들이지 않는다 — 서 있던 가로 차가 한 번 밀린 것과 같아서, 도로 밀면 길이 다시 뚫린다(늘 풀리는 판이다).
// 그림과 떨어진 순수 함수

/** 굴러온 뒤의 층과, 굴러온 차의 번호 · 굴러오기 전에 서 있던 칸 */
export interface RollIn {
  board: Board;
  car: number;
  from: number;
}

/** 굴러온 뒤 내 차를 빼기까지의 수: 굴러온 차를 도로 밀고, 나간다 */
export const ROLL_MOVES = 2;

/**
 * 길이 뚫린 층에서 차 한 대를 굴려 내 차의 줄을 막는다. moved 는 방금 손으로 민 차 — 그 차는 굴리지 않는다
 * (민 것을 게임이 도로 물린 것처럼 보인다). 내 차 앞줄에 닿을 수 있는 가로 차 가운데 내 차에 가장 가까운 줄의 것을,
 * 줄을 막은 채 갈 수 있는 데까지 굴린다. 길이 막혀 있거나 굴릴 차가 없으면 null
 */
export function rollIn(board: Board, moved: number): RollIn | null {
  const mine = board.cars[MINE];
  if (reachOf(board, MINE).min !== 0) return null;
  let best: RollIn | null = null,
    bestRow = -1;
  for (const [index, car] of board.cars.entries()) {
    const isAhead = car.axis === "x" && car.lane < mine.at;
    if (index === MINE || index === moved || !isAhead || car.lane <= bestRow) continue;
    const to = blockingSpot(board, index, mine.lane);
    if (to === null) continue;
    best = { board: slide(board, { car: index, to }), car: index, from: car.at };
    bestRow = car.lane;
  }
  return best;
}

/* ─── 내부 ─────────────────────────── */

// 가로 차가 lane 열을 덮은 채 설 수 있는 칸 가운데 지금 자리에서 가장 먼 칸. 닿지 못하면 null
function blockingSpot(board: Board, index: number, lane: number): number | null {
  const car = board.cars[index],
    reach = reachOf(board, index),
    // 머리가 이 칸에서 lane 까지 사이에 서면 lane 열을 덮는다
    first = lane - car.length + 1,
    low = Math.max(reach.min, first),
    high = Math.min(reach.max, lane);
  if (low > high) return null;
  return car.at < low ? high : low;
}

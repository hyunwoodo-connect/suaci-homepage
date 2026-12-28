import { describe, expect, it } from "vitest";

import type { Board } from "./board";
import { MINE, mirror, reachOf, readBoard, rollTo, slide } from "./board";
import { POOL } from "./pool";
import { ROLL_MOVES, rollIn } from "./roll";
import { movesLeft, solve } from "./solver";
import { seeded } from "./testing/mine";
import { strayShove } from "./testing/players";

/** 풀이 탐색을 여러 번 도는 테스트에 주는 시간 */
const SLOW_MS = 60000;

// 내 차(2열, 4~5행) 앞이 뚫려 있고, 3행 왼쪽 끝에 가로 차가 서 있다
const NEAR = readBoard("y242 x302");
// 1행과 3행에 가로 차가 한 대씩
const TWO_ROWS = readBoard("y242 x102 x302");
// 3행의 버스가 오른쪽 끝에 서 있다
const TRUCK = readBoard("y242 x333");

/** 풀이대로 밀다가 길이 뚫린 순간의 판과, 마지막으로 민 차 */
function opened(start: Board): { board: Board; moved: number } {
  let board = start,
    moved = MINE;
  for (const move of solve(board) ?? []) {
    if (reachOf(board, MINE).min === 0) break;
    board = slide(board, move);
    moved = move.car;
  }
  return { board, moved };
}

/** 반은 헛밀며 가다가 길이 뚫린 순간의 판과, 마지막으로 민 차 */
function stumbled(start: Board, random: () => number): { board: Board; moved: number } {
  let board = start,
    moved = MINE;
  while (reachOf(board, MINE).min !== 0) {
    const stray = strayShove(board, random),
      strayTo = rollTo(board, stray.car, stray.toward),
      move = random() < 0.5 ? { car: stray.car, to: strayTo } : solve(board)?.[0];
    if (!move) continue;
    const after = slide(board, move);
    if (after === board) continue;
    board = after;
    moved = move.car;
  }
  return { board, moved };
}

describe("차가 굴러와 길을 다시 막는다", () => {
  it("가로 차 한 대가 내 차의 줄로 굴러온다 — 뚫렸던 길이 막힌다", () => {
    const rolled = rollIn(NEAR, MINE);
    expect(rolled).toMatchObject({ car: 1, from: 0 });
    expect(rolled && reachOf(rolled.board, MINE).min).toBeGreaterThan(0);
  });

  it("줄을 막은 채 갈 수 있는 데까지 굴러간다", () => {
    expect(rollIn(NEAR, MINE)?.board.cars[1].at).toBe(2);
    expect(rollIn(TRUCK, MINE)?.board.cars[1].at).toBe(0);
  });

  it("내 차에 가장 가까운 줄의 차가 굴러온다 — 바로 코앞을 막는다", () => {
    expect(rollIn(TWO_ROWS, MINE)?.car).toBe(2);
  });

  it("방금 손으로 민 차는 굴러오지 않는다", () => {
    expect(rollIn(TWO_ROWS, 2)?.car).toBe(1);
    expect(rollIn(NEAR, 1)).toBeNull();
  });

  it("차의 수는 그대로고, 굴러온 차만 자리가 바뀐다", () => {
    const rolled = rollIn(TWO_ROWS, MINE);
    expect(rolled?.board.cars).toHaveLength(TWO_ROWS.cars.length);
    expect(rolled?.board.cars[1]).toEqual(TWO_ROWS.cars[1]);
  });

  it("길이 막혀 있으면 굴러오지 않는다", () => {
    expect(rollIn(readBoard("y242 x212 x002"), MINE)).toBeNull();
  });

  it("세로 차와 내 차 뒤의 차는 굴러오지 않는다", () => {
    expect(rollIn(readBoard("y242 y002 x502"), MINE)).toBeNull();
  });

  it(
    "금요일의 어느 판에서든, 풀이대로 길을 뚫은 순간에 굴러올 차가 있고 그 뒤 두 수면 나간다",
    () => {
      for (const text of POOL[4])
        for (const start of [readBoard(text), mirror(readBoard(text))]) {
          const { board, moved } = opened(start),
            rolled = rollIn(board, moved);
          expect(rolled, text).not.toBeNull();
          if (rolled) expect(movesLeft(rolled.board), text).toBe(ROLL_MOVES);
        }
    },
    SLOW_MS,
  );

  it(
    "헛밀며 길을 뚫은 자리에서도, 굴러왔다면 두 수에 풀리는 판이다",
    () => {
      const random = seeded(7);
      for (const text of POOL[4]) {
        const { board, moved } = stumbled(readBoard(text), random),
          rolled = rollIn(board, moved);
        if (rolled) expect(movesLeft(rolled.board), text).toBe(ROLL_MOVES);
      }
    },
    SLOW_MS,
  );
});

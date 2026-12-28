import { describe, expect, it } from "vitest";

import type { Board } from "./board";
import { isOut, readBoard, slide } from "./board";
import { movesLeft, solve } from "./solver";

/** 풀이대로 밀어 본 판 */
function follow(board: Board): Board {
  let now = board;
  for (const move of solve(board) ?? []) {
    const after = slide(now, move);
    expect(after).not.toBe(now);
    now = after;
  }
  return now;
}

describe("풀이 탐색", () => {
  it("길이 뚫려 있으면 한 수다", () => {
    expect(solve(readBoard("y242"))).toEqual([{ car: 0, to: 0 }]);
  });

  it("이미 나갔으면 둘 것이 없다", () => {
    expect(solve(readBoard("y202"))).toEqual([]);
  });

  it("막은 차 하나를 비키고 나간다 — 두 수", () => {
    const board = readBoard("y242 x212");
    expect(movesLeft(board)).toBe(2);
    expect(isOut(follow(board))).toBe(true);
  });

  it("민 차는 끝까지 굴러간다 — 몇 칸을 가든 한 수다", () => {
    // 막은 버스가 세 칸 굴러가야 길이 난다
    expect(movesLeft(readBoard("y242 x203"))).toBe(2);
  });

  it("비킬 데가 없으면 풀 수 없다", () => {
    // 여섯 칸을 꽉 채운 가로줄
    expect(solve(readBoard("y242 x203 x233"))).toBeNull();
    // 내 차의 길에 선 기둥
    expect(solve(readBoard("y242 p21"))).toBeNull();
  });

  it("굴러가다 마는 자리는 없다 — 한 칸만 비키면 되는 차도 벽까지 간다", () => {
    // 3행의 차는 한 칸만 비키면 되지만 어느 쪽으로 밀든 벽까지 굴러간다
    const way = solve(readBoard("y242 x322")) ?? [];
    expect([0, 4]).toContain(way[0].to);
  });

  it("겹친 판은 풀지 않는다", () => {
    expect(solve(readBoard("y242 x412"))).toBeNull();
  });

  it("가장 적은 수를 찾는다 — 돌아가는 길이 있어도", () => {
    // 막은 차를 왼쪽으로 한 번에 비킬 수 있다(오른쪽은 다른 차부터 치워야 한다)
    const board = readBoard("y242 x222 y422");
    expect(movesLeft(board)).toBe(2);
  });
});

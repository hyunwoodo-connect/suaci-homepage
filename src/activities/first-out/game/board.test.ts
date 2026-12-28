import { describe, expect, it } from "vitest";

import { isOut, mirror, occupancy, readBoard, reachOf, SIZE, slide, writeBoard } from "./board";

// 내 차(세로, 2열, 4~5행). 2행의 가로 차가 길을 막았고 그 오른쪽 끝 (5, 2)에 기둥. 0행에 가로 차 하나 더
const TEXT = "y242 x212 x032 p52";

describe("층을 글자로 읽고 쓴다", () => {
  it("읽은 것을 쓰면 같은 글자다", () => {
    expect(writeBoard(readBoard(TEXT))).toBe(TEXT);
  });

  it("겹치거나 벽 밖에 나간 층은 없는 층이다", () => {
    expect(occupancy(readBoard(TEXT))).not.toBeNull();
    expect(occupancy(readBoard("y242 x412"))).toBeNull();
    expect(occupancy(readBoard("y242 x052"))).toBeNull();
    expect(occupancy(readBoard("y242 x012 p10"))).toBeNull();
  });
});

describe("차는 막힌 데까지만 밀린다", () => {
  const board = readBoard(TEXT);

  it("다른 차 앞에서 멈춘다 — 내 차는 길을 막은 차 밑까지만", () => {
    expect(reachOf(board, 0)).toEqual({ min: 3, max: 4 });
  });

  it("벽 앞에서 멈춘다", () => {
    expect(reachOf(board, 2)).toEqual({ min: 0, max: 4 });
  });

  it("기둥 앞에서 멈춘다", () => {
    expect(reachOf(board, 1)).toEqual({ min: 0, max: 3 });
  });

  it("막은 차를 건너뛴 칸으로는 못 간다", () => {
    expect(slide(board, { car: 0, to: 0 })).toBe(board);
    expect(slide(board, { car: 0, to: 1 })).toBe(board);
    expect(slide(board, { car: 0, to: 2 })).toBe(board);
    expect(slide(board, { car: 0, to: 3 })).not.toBe(board);
  });

  it("벽 밖·칸 사이·없는 차로는 못 민다", () => {
    expect(slide(board, { car: 2, to: -1 })).toBe(board);
    expect(slide(board, { car: 2, to: SIZE - 1 })).toBe(board);
    expect(slide(board, { car: 2, to: 1.5 })).toBe(board);
    expect(slide(board, { car: 9, to: 0 })).toBe(board);
  });

  it("민 뒤에도 겹친 것이 없다", () => {
    const after = slide(board, { car: 1, to: 3 });
    expect(occupancy(after)).not.toBeNull();
    expect(after.cars[1].at).toBe(3);
  });
});

describe("출구", () => {
  it("내 차가 맨 윗칸에 닿아야 나간 것이다", () => {
    const board = readBoard(TEXT);
    expect(isOut(board)).toBe(false);
    const cleared = slide(board, { car: 1, to: 3 });
    expect(isOut(slide(cleared, { car: 0, to: 1 }))).toBe(false);
    expect(isOut(slide(cleared, { car: 0, to: 0 }))).toBe(true);
  });
});

describe("좌우로 뒤집기", () => {
  it("두 번 뒤집으면 제자리이고, 뒤집어도 겹치지 않는다", () => {
    const board = readBoard(TEXT),
      flipped = mirror(board);
    expect(occupancy(flipped)).not.toBeNull();
    expect(flipped.cars[0].lane).toBe(3);
    expect(writeBoard(mirror(flipped))).toBe(TEXT);
  });
});

import { describe, expect, it } from "vitest";

import { cellX, cellY, freeCells, kindDeck, startCells } from "./board";
import { CEILING, COLS, GOAL, HALF_WIDTH, PADDLE_Y, ROWS, START_NOTES } from "./rules";

const steady = () => 0.5;

describe("to-do board", () => {
  it("종류 묶음 → 목표 장수만큼이고, 처음 벽과 나중 것에 특별한 것이 고루 있다", () => {
    const deck = kindDeck(steady);
    expect(deck).toHaveLength(GOAL);
    const first = deck.slice(0, START_NOTES),
      rest = deck.slice(START_NOTES);
    for (const half of [first, rest]) {
      expect(half.filter((kind) => kind === "multi")).toHaveLength(2);
      expect(half.filter((kind) => kind === "burst")).toHaveLength(2);
      expect(half.filter((kind) => kind === "wide")).toHaveLength(1);
    }
  });

  it("처음 벽 → 정해진 장수가 붙고 급한 일만 두 번 맞아야 한다", () => {
    const cells = startCells(kindDeck(steady)),
      notes = cells.filter((note) => note !== null);
    expect(cells).toHaveLength(COLS * ROWS);
    expect(notes).toHaveLength(START_NOTES);
    for (const note of notes) expect(note.hp).toBe(note.kind === "urgent" ? 2 : 1);
  });

  it("칸의 자리 → 모두 벽 안, 쿠션보다 한참 위", () => {
    expect(cellX(0)).toBeGreaterThan(-HALF_WIDTH);
    expect(cellX(COLS - 1)).toBeLessThan(HALF_WIDTH);
    expect(cellY(0)).toBeGreaterThan(PADDLE_Y + 1.5);
    expect(cellY(ROWS - 1)).toBeLessThan(CEILING - 0.4);
  });

  it("빈칸 → 붙어 있는 칸과 공이 지나가는 칸은 뺀다", () => {
    const cells = startCells(kindDeck(steady)),
      all = freeCells(cells, []),
      spot = all[0],
      col = spot % COLS,
      row = (spot - col) / COLS,
      ball = { x: cellX(col), y: cellY(row) };
    expect(all).toHaveLength(COLS * ROWS - START_NOTES);
    expect(freeCells(cells, [ball])).not.toContain(spot);
  });
});

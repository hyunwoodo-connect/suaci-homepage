import { describe, expect, it } from "vitest";

import { SIZE } from "./board";
import { ARROW_CELLS, GATE_CELLS, layoutOf } from "./layout";

const SCREENS = [
  { name: "세운 폰", width: 390, height: 844 },
  { name: "작은 폰", width: 360, height: 640 },
  { name: "눕힌 폰", width: 844, height: 390 },
];

describe("주차장의 자리", () => {
  for (const { name, width, height } of SCREENS)
    it(`${name}(${width}×${height})에서 잘리지 않고, 출구와 그 위의 화살표까지 위 판에 가리지 않는다`, () => {
      const { cell, left, top } = layoutOf(width, height),
        board = cell * SIZE,
        gate = cell * (GATE_CELLS + ARROW_CELLS);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(left + board).toBeLessThanOrEqual(width - 8);
      expect(top - gate).toBeGreaterThanOrEqual(64);
      expect(top + board).toBeLessThanOrEqual(height - 8);
      // 차 한 칸이 엄지로 잡힐 크기
      expect(cell).toBeGreaterThanOrEqual(44);
    });

  it("세운 폰에서는 화면 가운데보다 아래에 둔다 — 엄지가 닿는 쪽", () => {
    const { cell, top } = layoutOf(390, 844),
      middle = top + (cell * SIZE) / 2;
    expect(middle).toBeGreaterThan(844 / 2);
  });
});

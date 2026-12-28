import { describe, expect, it } from "vitest";

import { GOAL } from "./kinds";
import { cellBox, layoutFor, slotBox } from "./layout";
import { CELLS } from "./round";

const SCREENS = [
  ["폰", 390, 844],
  ["작은 폰", 360, 640],
  ["눕힌 폰", 844, 390],
  ["눕힌 작은 폰", 640, 360],
] as const;

describe("layout", () => {
  it.each(SCREENS)("%s: 양말 칸이 모두 화면 안이고 44px 이상이다", (_name, width, height) => {
    const layout = layoutFor(width, height);
    expect(layout.cell).toBeGreaterThanOrEqual(44);
    for (let index = 0; index < CELLS; index += 1) {
      const box = cellBox(layout, index);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(width);
      expect(box.y + box.h).toBeLessThanOrEqual(height);
      // 서랍과 겹치지 않는다
      expect(box.y).toBeGreaterThanOrEqual(layout.drawer.y + layout.drawer.h);
    }
  });

  it.each(SCREENS)("%s: 서랍 칸과 고양이가 화면 안이다", (_name, width, height) => {
    const layout = layoutFor(width, height),
      last = slotBox(layout, GOAL - 1);
    expect(last.x + last.w).toBeLessThanOrEqual(layout.cat.x - layout.cat.r);
    expect(layout.cat.x + layout.cat.r).toBeLessThanOrEqual(width);
    expect(last.y + last.h).toBeLessThanOrEqual(layout.drawer.y + layout.drawer.h);
  });

  it("자리 0 번이 맨 아랫줄이다(엄지에 가까운 쪽부터 채운다)", () => {
    const layout = layoutFor(390, 844);
    expect(cellBox(layout, 0).y).toBeGreaterThan(cellBox(layout, layout.cols).y);
  });

  it("세운 폰: 양말 판이 서랍 아래를 거의 다 채운다(가운데가 비지 않는다)", () => {
    const layout = layoutFor(390, 844),
      gap = layout.board.y - (layout.drawer.y + layout.drawer.h);
    expect(layout.cell).toBeGreaterThan(110);
    expect(gap).toBeLessThan(90);
  });
});

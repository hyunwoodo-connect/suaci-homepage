import { describe, expect, it } from "vitest";

import { layOut, slotAt } from "./layout";
import { GOAL } from "./tapes";

const SCREENS = [
  [390, 844],
  [360, 640],
  [320, 568],
  [844, 390],
  [640, 360],
  [1280, 800],
] as const;

describe("layout", () => {
  it("상자와 뜯은 것 줄이 어느 화면에서도 잘리지 않고 위쪽 단추 아래에 있다", () => {
    for (const [width, height] of SCREENS) {
      const layout = layOut(width, height),
        { boxX, boxY, size } = layout,
        first = slotAt(layout, 0),
        last = slotAt(layout, GOAL - 1);
      expect(boxX).toBeGreaterThanOrEqual(0);
      expect(boxX + size).toBeLessThanOrEqual(width);
      expect(boxY).toBeGreaterThanOrEqual(64);
      expect(boxY + size).toBeLessThanOrEqual(height);
      for (const slot of [first, last]) {
        expect(slot.x).toBeGreaterThanOrEqual(13);
        expect(slot.x).toBeLessThanOrEqual(width - 13);
        expect(slot.y).toBeGreaterThanOrEqual(64);
        expect(slot.y).toBeLessThanOrEqual(height - 13);
      }
    }
  });

  it("세운 폰: 줄은 상자 아래, 조작 안내(아래 44~88px)와 겹치지 않는다", () => {
    for (const [width, height] of SCREENS.filter(([w, h]) => h > w)) {
      const layout = layOut(width, height),
        slot = slotAt(layout, 0);
      expect(layout.isLow).toBe(false);
      expect(slot.y - 13).toBeGreaterThanOrEqual(layout.boxY + layout.size);
      expect(slot.y + 13).toBeLessThanOrEqual(height - 92);
    }
  });

  it("눕힌 폰: 줄은 상자 오른쪽에 선다", () => {
    const layout = layOut(844, 390),
      slot = slotAt(layout, 0);
    expect(layout.isLow).toBe(true);
    expect(slot.x - 13).toBeGreaterThanOrEqual(layout.boxX + layout.size);
    expect(layout.size).toBeGreaterThanOrEqual(280);
  });
});

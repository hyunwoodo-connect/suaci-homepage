import { describe, expect, it } from "vitest";

import { hexToRgb, mixPaint, rgbToHex } from "./color";

describe("color", () => {
  it("hexToRgb·rgbToHex: 오가도 같은 색", () => {
    const hex = rgbToHex(hexToRgb("#BE7172"));
    expect(hex).toBe("#be7172");
  });

  it("mixPaint: 빈 접시 → null", () => {
    expect(mixPaint([])).toBeNull();
  });

  it("mixPaint: 한 색 → 그 색", () => {
    expect(mixPaint([[200, 100, 50]])).toEqual([200, 100, 50]);
  });

  it("mixPaint: 두 색 → 밝기 평균보다 어둡다(물감처럼)", () => {
    const mixed = mixPaint([
      [255, 0, 0],
      [0, 0, 255],
    ]);
    expect(mixed?.[0]).toBeLessThan(128);
  });
});

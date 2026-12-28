import { describe, expect, it } from "vitest";

import { fitRoom, turned } from "./fit";
import { DIRS } from "./room";

describe("방의 자리", () => {
  const screens = [
    [390, 844],
    [360, 640],
    [844, 390],
    [640, 360],
    [320, 568],
    [1280, 800],
  ] as const;

  it("어느 화면에서도 방이 잘리지 않고, 틀의 위쪽 단추 아래에 놓인다", () => {
    for (const [width, height] of screens) {
      const fit = fitRoom(width, height);
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.left + fit.width).toBeLessThanOrEqual(width);
      expect(fit.top).toBeGreaterThanOrEqual(68);
      expect(fit.top + fit.height).toBeLessThanOrEqual(height);
    }
  });

  it("세운 폰은 아래에 엄지가 밀 자리가 남는다", () => {
    const fit = fitRoom(390, 844);
    expect(fit.isTurned).toBe(false);
    expect(844 - (fit.top + fit.height)).toBeGreaterThanOrEqual(100);
    expect(fit.cell).toBeGreaterThanOrEqual(36);
  });

  it("눕힌 폰은 방도 눕혀서 칸이 작아지지 않는다", () => {
    const fit = fitRoom(844, 390);
    expect(fit.isTurned).toBe(true);
    expect(fit.width).toBeGreaterThan(fit.height);
    expect(fit.cell).toBeGreaterThanOrEqual(30);
  });

  it("눕힌 방의 쪽 바꾸기는 두 번 하면 제자리고, 세운 방은 그대로다", () => {
    for (const dir of DIRS) {
      const once = turned(dir, true);
      expect(once).not.toBe(dir);
      expect(turned(once, true)).toBe(dir);
      expect(turned(dir, false)).toBe(dir);
    }
  });
});

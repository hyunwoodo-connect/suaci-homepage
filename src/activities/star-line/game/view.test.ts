import { describe, expect, it } from "vitest";

import { fitSky, toScreen } from "./view";

/** 긋는 자리의 아래 끝이 화면의 어느 높이인가(px) */
function bottomOf(width: number, height: number, rail: number): number {
  const fit = fitSky(width, height, rail);
  return toScreen(fit, { x: 0, y: fit.arena.h }).y;
}

describe("view", () => {
  it("fitSky: 눕힌 화면 → 긋는 자리가 난간 윗선보다 위에서 끝난다(별이 난간 밑에 묻히지 않는다)", () => {
    for (const [width, height] of [
      [844, 390],
      [667, 375],
      [932, 430],
    ]) {
      const rail = height * 0.75;
      expect(bottomOf(width, height, rail)).toBeLessThan(rail);
    }
  });

  it("fitSky: 세로 화면 → 난간이 사람 머리 위의 띠보다 높이 올라와 있으면 그 위에서 끝난다", () => {
    expect(bottomOf(390, 844, 844)).toBeCloseTo(844 * 0.6, 0);
    expect(bottomOf(390, 844, 400)).toBeLessThan(400);
  });

  it("fitSky: 긋는 자리의 짧은 변이 1 이다", () => {
    for (const [width, height] of [
      [390, 844],
      [844, 390],
    ]) {
      const { arena } = fitSky(width, height, height * 0.74);
      expect(Math.min(arena.w, arena.h)).toBeCloseTo(1);
    }
  });
});

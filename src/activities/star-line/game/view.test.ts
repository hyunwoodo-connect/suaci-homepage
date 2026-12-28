import { describe, expect, it } from "vitest";

import { REACH, SKY_RADIUS } from "./sky";
import { fitView, skyAngle, toScreen, toSky } from "./view";

describe("화면 맞춤", () => {
  it("화면 → 별자리 → 화면은 제자리다(하늘이 돌아도)", () => {
    const view = { ...fitView(390, 844), angle: skyAngle(13, 4200) };
    const sky = toSky(view, 123, 456),
      back = toScreen(view, sky);
    expect(back.x).toBeCloseTo(123, 6);
    expect(back.y).toBeCloseTo(456, 6);
  });

  it("하늘은 벽시계로 돈다: 13도/초로 2초면 26도", () => {
    expect(skyAngle(13, 2000)).toBeCloseTo((26 * Math.PI) / 180, 9);
    expect(skyAngle(0, 99999)).toBe(0);
  });

  it.each([
    [390, 844],
    [360, 640],
    [844, 390],
  ])(
    "%i×%i: 어떻게 돌아도 가장 바깥 별이 화면 안이고 위 판·아래 안내와 안 겹친다",
    (width, height) => {
      const view = fitView(width, height),
        reach = (SKY_RADIUS + REACH / 2) * view.unit;
      expect(view.cx - reach).toBeGreaterThanOrEqual(0);
      expect(view.cx + reach).toBeLessThanOrEqual(width);
      expect(view.cy - reach).toBeGreaterThanOrEqual(56);
      expect(view.cy + reach).toBeLessThanOrEqual(height);
    },
  );

  it("폰(390×844)에서 별을 누르는 자리는 지름 44px 이상이다", () => {
    expect(fitView(390, 844).unit * REACH * 2).toBeGreaterThanOrEqual(44);
    expect(fitView(360, 640).unit * REACH * 2).toBeGreaterThanOrEqual(40);
  });
});

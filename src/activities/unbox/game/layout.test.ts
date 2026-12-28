import { describe, expect, it } from "vitest";

import { demoHandY, HAND, layOut, shelfAt, slotAt, wordAt } from "./layout";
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

  it("한마디: 세운 폰은 상자 위, 눕힌 폰은 상자 왼쪽 — 어디서든 상자(테이프)를 덮지 않는다", () => {
    for (const [width, height] of SCREENS) {
      const layout = layOut(width, height),
        spot = wordAt(layout, width);
      if (layout.isLow) expect(spot.x + spot.maxWidth / 2).toBeLessThanOrEqual(layout.boxX);
      else expect(spot.y).toBeLessThan(layout.boxY);
      expect(spot.x - spot.maxWidth / 2).toBeGreaterThanOrEqual(0);
      expect(spot.maxWidth).toBeGreaterThanOrEqual(120);
    }
  });

  it("손짓 시연의 손: 세운 폰은 상자 아래(뜯은 것 줄 밑), 눕힌 폰은 상자 안 아래쪽", () => {
    const tall = layOut(390, 844),
      low = layOut(844, 390);
    expect(demoHandY(tall, 844)).toBeGreaterThan(slotAt(tall, 0).y + 9);
    expect(demoHandY(low, 390)).toBeGreaterThan(low.boxY + low.size * 0.7);
    expect(demoHandY(low, 390)).toBeLessThan(low.boxY + low.size);
  });

  it("손짓 시연의 손은 세운 폰 어디서든 뜯은 것 줄·조작 안내(아래 44~88px)와 겹치지 않는다 — 그 사이에 틈이 없는 낮은 폰은 상자 안 아래쪽", () => {
    for (const [width, height] of SCREENS) {
      const layout = layOut(width, height),
        tip = demoHandY(layout, height),
        foot = tip + HAND * layout.scale,
        box = layout.boxY + layout.size;
      if (layout.isLow) continue;
      if (tip > box) expect(tip).toBeGreaterThan(slotAt(layout, 0).y + 9);
      else expect(tip).toBeGreaterThan(layout.boxY + layout.size * 0.7);
      expect(foot).toBeLessThanOrEqual(tip > box ? height - 88 : box);
    }
  });

  it("작은 폰(360×640)에서는 손이 상자 안 아래쪽에 선다", () => {
    const small = layOut(360, 640),
      tip = demoHandY(small, 640);
    expect(tip + HAND * small.scale).toBeLessThan(small.boxY + small.size);
  });

  it("끝 화면: 꺼낸 물건 열 개가 화면 안에 겹치지 않게 놓이고, 한가운데의 글(한 줄·기록)을 가리지 않는다", () => {
    for (const [width, height] of SCREENS) {
      const layout = layOut(width, height),
        spots = Array.from({ length: GOAL }, (_, i) => shelfAt(layout, width, height, i)),
        middle = height * 0.46;
      for (const { x, y, radius } of spots) {
        expect(x - radius).toBeGreaterThanOrEqual(0);
        expect(x + radius).toBeLessThanOrEqual(width);
        expect(y - radius * 1.2).toBeGreaterThanOrEqual(layout.isLow ? middle + 100 : 64);
        expect(y + radius * 1.2).toBeLessThanOrEqual(layout.isLow ? height : middle - 78);
      }
      for (let a = 0; a < GOAL; a += 1)
        for (let b = a + 1; b < GOAL; b += 1) {
          const far = Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);
          expect(far).toBeGreaterThanOrEqual(spots[a].radius * 2.4);
        }
    }
  });
});

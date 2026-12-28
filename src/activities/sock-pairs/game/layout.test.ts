import { describe, expect, it } from "vitest";

import { GOAL } from "./kinds";
import type { Box } from "./layout";
import {
  cellBox,
  closingBoxes,
  layoutFor,
  slotBox,
  swapArcs,
  swapBounds,
  swapBox,
  swapSwell,
} from "./layout";
import { CELLS } from "./round";

const SCREENS = [
  ["폰", 390, 844],
  ["작은 폰", 360, 640],
  ["눕힌 폰", 844, 390],
  ["눕힌 작은 폰", 640, 360],
] as const;

/** 게임이 판을 띄우는 아래 안전 영역(Game 의 SAFE_BOTTOM 과 같은 값) */
const SAFE_BOTTOM = 14;

/** 카드가 실제로 그려지는 네모: 칸보다 조금 작고(paintCard 의 여백), 띄운 장은 scale 만큼 크다. 테두리 굵기까지 넉넉히 친다 */
function drawn(box: Box, scale: number): Box {
  const side = box.w * 0.86 * scale + 4,
    centerX = box.x + box.w / 2,
    centerY = box.y + box.h / 2;
  return { x: centerX - side / 2, y: centerY - side / 2, w: side, h: side };
}

function overlaps(one: Box, other: Box): boolean {
  const isApartX = one.x + one.w <= other.x || other.x + other.w <= one.x,
    isApartY = one.y + one.h <= other.y || other.y + other.h <= one.y;
  return !isApartX && !isApartY;
}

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

  it.each(SCREENS)(
    "%s: 자리를 바꾸는 두 장은 어느 두 칸 사이에서도, 가는 내내 겹치지 않는다",
    (_name, width, height) => {
      const layout = layoutFor(width, height, SAFE_BOTTOM),
        bounds = swapBounds(layout, width);
      let touching = 0;
      for (let a = 0; a < CELLS; a += 1) {
        for (let b = 0; b < CELLS; b += 1) {
          if (a === b) continue;
          const from = cellBox(layout, a),
            to = cellBox(layout, b),
            arcs = swapArcs(from, to, bounds);
          for (let step = 0; step <= 50; step += 1) {
            const t = step / 50,
              lifted = drawn(swapBox(from, to, arcs.a, t, bounds), swapSwell(t)),
              under = drawn(swapBox(to, from, arcs.b, t, bounds), 1);
            if (overlaps(lifted, under)) touching += 1;
          }
        }
      }
      expect(touching).toBe(0);
    },
  );

  it.each(SCREENS)(
    "%s: 자리를 바꾸는 두 장은 어느 두 칸 사이에서도, 가는 내내 화면 안이다(아래 안전 영역도 안 밟는다)",
    (_name, width, height) => {
      const layout = layoutFor(width, height, SAFE_BOTTOM),
        bounds = swapBounds(layout, width),
        floor = height - SAFE_BOTTOM;
      let outside = 0;
      for (let a = 0; a < CELLS; a += 1) {
        for (let b = 0; b < CELLS; b += 1) {
          if (a === b) continue;
          const from = cellBox(layout, a),
            to = cellBox(layout, b),
            arcs = swapArcs(from, to, bounds);
          for (let step = 0; step <= 50; step += 1) {
            const t = step / 50,
              lifted = drawn(swapBox(from, to, arcs.a, t, bounds), swapSwell(t)),
              under = drawn(swapBox(to, from, arcs.b, t, bounds), 1);
            for (const box of [lifted, under]) {
              const isInside =
                box.x >= 0 &&
                box.x + box.w <= width &&
                box.y >= layout.drawer.y + layout.drawer.h &&
                box.y + box.h <= floor;
              if (!isInside) outside += 1;
            }
          }
        }
      }
      expect(outside).toBe(0);
    },
  );

  it.each(SCREENS)(
    "%s: 자리를 바꾸는 두 장은 제자리에서 떠나 서로의 자리에 닿는다",
    (_name, width, height) => {
      const layout = layoutFor(width, height, SAFE_BOTTOM),
        bounds = swapBounds(layout, width),
        from = cellBox(layout, 0),
        to = cellBox(layout, CELLS - 1),
        arcs = swapArcs(from, to, bounds);
      expect(swapBox(from, to, arcs.a, 0, bounds)).toEqual(from);
      expect(swapBox(from, to, arcs.a, 1, bounds)).toEqual(to);
      expect(swapBox(to, from, arcs.b, 1, bounds)).toEqual(from);
    },
  );

  it.each(SCREENS)("%s: 끝 장면의 침대가 화면 안이고 서랍 아래다", (_name, width, height) => {
    const { drawer, bed } = closingBoxes(width, height);
    expect(bed.y).toBeGreaterThanOrEqual(drawer.y + drawer.h);
    expect(bed.y + bed.h).toBeLessThanOrEqual(height);
    expect(bed.x).toBeGreaterThanOrEqual(0);
    expect(bed.x + bed.w).toBeLessThanOrEqual(width);
  });

  it.each([
    ["눕힌 폰", 844, 390],
    ["눕힌 작은 폰", 640, 360],
  ] as const)(
    "%s: 끝 장면의 침대는 오른쪽 절반에 놓인다(왼쪽 절반은 기록 글의 자리)",
    (_name, width, height) => {
      const { bed } = closingBoxes(width, height);
      expect(bed.x).toBeGreaterThanOrEqual(width / 2);
    },
  );
});

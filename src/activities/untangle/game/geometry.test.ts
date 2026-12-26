import { describe, expect, it } from "vitest";

import { countCrossings, crossingPoint, isCrossing, markCrossed } from "./geometry";
import type { Cord, Point } from "./geometry";

const at = (x: number, y: number): Point => ({ x, y });

describe("줄이 겹쳤나", () => {
  it("가로지르는 두 줄은 겹친 것이다", () => {
    expect(isCrossing(at(0, 0), at(1, 1), at(0, 1), at(1, 0))).toBe(true);
  });

  it("떨어져 있거나 나란한 두 줄은 겹치지 않았다", () => {
    expect(isCrossing(at(0, 0), at(1, 0), at(0, 1), at(1, 1))).toBe(false);
    expect(isCrossing(at(0, 0), at(1, 1), at(2, 0), at(3, 5))).toBe(false);
  });

  it("끝이 닿기만 한 것은 겹친 것이 아니다 — 같은 구슬에 묶인 두 줄이 그렇다", () => {
    expect(isCrossing(at(0, 0), at(1, 1), at(1, 1), at(2, 0))).toBe(false);
  });

  it("겹친 자리를 찾는다", () => {
    const meet = crossingPoint(at(0, 0), at(2, 2), at(0, 2), at(2, 0), at(0, 0));
    expect(meet.x).toBeCloseTo(1);
    expect(meet.y).toBeCloseTo(1);
  });

  it("겹친 쌍을 세고, 겹친 줄마다 표시한다", () => {
    const spots = [at(0, 0), at(1, 1), at(0, 1), at(1, 0), at(5, 5), at(6, 5)];
    const cords: Cord[] = [
      [0, 1],
      [2, 3],
      [4, 5],
    ];
    const crossed: boolean[] = [];
    expect(countCrossings(spots, cords)).toBe(1);
    expect(markCrossed(spots, cords, crossed)).toBe(1);
    expect(crossed).toEqual([true, true, false]);
  });
});

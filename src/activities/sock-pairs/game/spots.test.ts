import { describe, expect, it } from "vitest";

import { CELLS } from "./round";
import { spotOf } from "./spots";

describe("양말이 놓이는 자리", () => {
  for (const isWide of [false, true]) {
    const name = isWide ? "눕힌 화면" : "세운 화면";

    it(`${name}: 어느 두 자리도 겹치지 않는다(양말 하나의 너비보다 멀다)`, () => {
      for (let a = 0; a < CELLS; a += 1)
        for (let b = a + 1; b < CELLS; b += 1) {
          const one = spotOf(a, isWide),
            other = spotOf(b, isWide),
            gap = Math.hypot(one.x - other.x, one.z - other.z);
          expect(gap).toBeGreaterThan(0.38);
        }
    });

    it(`${name}: 번호가 작은 자리가 화면 아래(카메라) 쪽이다`, () => {
      const first = spotOf(0, isWide),
        last = spotOf(CELLS - 1, isWide);
      expect(first.z).toBeGreaterThan(last.z);
    });

    it(`${name}: 같은 번호는 늘 같은 자리다`, () => {
      expect(spotOf(7, isWide)).toEqual(spotOf(7, isWide));
    });
  }
});

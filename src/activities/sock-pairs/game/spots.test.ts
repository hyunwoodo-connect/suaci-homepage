import { describe, expect, it } from "vitest";

import { CELLS, SIT_NUDGES } from "./round";
import { AISLE, ARM_REACH, perchOf, seatFor, spotOf } from "./spots";

/** 고양이 몸의 반(m)과 뭉치의 반지름(m) */
const CAT_HALF = 0.31,
  BALL = 0.15;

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

    it(`${name}: 한가운데 길은 비어 있다 — 내가 지나가도 양말을 깔고 앉지 않는다`, () => {
      for (let cell = 0; cell < CELLS; cell += 1)
        expect(Math.abs(spotOf(cell, isWide).x)).toBeGreaterThan(AISLE.side + BALL + 0.12);
    });

    it(`${name}: 어느 양말이든 내가 앉을 자리는 길 안이고, 거기서 손이 닿는다`, () => {
      for (let cell = 0; cell < CELLS; cell += 1) {
        const spot = spotOf(cell, isWide),
          seat = seatFor(spot),
          reach = Math.hypot(spot.x - seat.x, spot.z - seat.z);
        expect(Math.abs(seat.x)).toBeLessThanOrEqual(AISLE.side);
        expect(seat.z).toBeGreaterThanOrEqual(AISLE.backZ);
        expect(seat.z).toBeLessThanOrEqual(AISLE.frontZ);
        // 눕힌 화면은 바깥 칸이 멀다 — 거기는 몸을 눕혀 뻗는다
        expect(reach).toBeLessThan(isWide ? ARM_REACH + 0.56 : ARM_REACH + 0.32);
      }
    });

    it(`${name}: 깔고 앉은 고양이는 그 양말 바로 위에 있다 — 몸이 뭉치를 다 덮는다`, () => {
      for (let cell = 0; cell < CELLS; cell += 1) {
        const spot = spotOf(cell, isWide),
          perch = perchOf(spot, SIT_NUDGES),
          gap = Math.hypot(perch.x - spot.x, perch.z - spot.z);
        expect(gap).toBeLessThan(CAT_HALF - BALL);
      }
    });

    it(`${name}: 고양이는 맞을 때마다 더 밀려나고, 다 맞으면 양말이 통째로 드러난다`, () => {
      const spot = spotOf(5, isWide);
      let before = -1;
      for (let left = SIT_NUDGES; left >= 0; left -= 1) {
        const perch = perchOf(spot, left),
          gap = Math.hypot(perch.x - spot.x, perch.z - spot.z);
        expect(gap).toBeGreaterThan(before);
        before = gap;
      }
      expect(before).toBeGreaterThan(CAT_HALF + BALL);
    });
  }
});

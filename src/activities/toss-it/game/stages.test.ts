import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { idealThrow } from "./flick";
import { beginRound, startRound } from "./round";
import { SPOTS, drawSpots } from "./stages";

describe("drawSpots — 판마다 다른 자리", () => {
  it("자리의 수는 같고, 배우는 첫 보고서와 마지막 보고서는 제 차례에 온다", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const spots = drawSpots(seeded(seed));
      expect(spots).toHaveLength(SPOTS.length);
      expect(spots[0]).toMatchObject({ stage: 0, hasCat: false, sway: 0 });
      expect(Math.abs(spots[0].wind)).toBe(0);
      expect(spots[spots.length - 1]).toMatchObject({ stage: 5, sway: 0, hasCat: false });
    }
  });

  it("판마다 다르고, 어느 자리든 손이 낼 수 있는 세기로 닿는다", () => {
    expect(drawSpots(seeded(1))).not.toEqual(drawSpots(seeded(2)));
    for (let seed = 1; seed <= 30; seed += 1) {
      const spots = drawSpots(seeded(seed));
      spots.forEach((spot, at) => {
        const round = startRound(null, at, spots);
        beginRound(round);
        const { power } = idealThrow(round.target, spot.wind);
        expect(power).toBeGreaterThanOrEqual(0);
        expect(power).toBeLessThan(0.98);
      });
    }
  });
});

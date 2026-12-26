import { describe, expect, it } from "vitest";

import { countCrossings } from "./geometry";
import { KNOTS, MOST_BEADS, MOST_CORDS } from "./knots";
import { BEAD_GAP, EDGE_PAD, HALF_H, HALF_W } from "./rules";
import { fewestToRestore, layOut, seeded, settle, swat, tangle } from "./shuffle";

const SEEDS = 120;

describe("줄 섞기", () => {
  it("모든 줄은 풀린 배치에서 섞는다 — 제자리로 돌리면 반드시 풀린다", () => {
    for (const knot of KNOTS)
      for (let seed = 1; seed <= SEEDS; seed += 1) {
        const homes = layOut(knot, seeded(seed));
        expect(countCrossings(homes, knot.cords)).toBe(0);
      }
  });

  it("섞은 줄은 꼬여 있고, 딱 정해 둔 수만큼 옮겨야 풀린다(더 적게는 안 된다)", () => {
    for (const knot of KNOTS)
      for (let seed = 1; seed <= SEEDS; seed += 1) {
        const rand = seeded(seed),
          homes = layOut(knot, rand),
          spots = tangle(knot, homes, rand);
        expect(countCrossings(spots, knot.cords)).toBeGreaterThanOrEqual(knot.moves);
        expect(fewestToRestore(knot, homes, spots)).toHaveLength(knot.moves);
      }
  });

  it("못 박힌 구슬은 섞어도 제자리에 있고, 구슬은 판 안에서 서로 떨어져 있다", () => {
    const wide = HALF_W - EDGE_PAD + 1e-6,
      deep = HALF_H - EDGE_PAD + 1e-6;
    for (const knot of KNOTS)
      for (let seed = 1; seed <= SEEDS; seed += 1) {
        const rand = seeded(seed),
          homes = layOut(knot, rand),
          spots = tangle(knot, homes, rand);
        for (const pin of knot.pins) expect(spots[pin]).toEqual(homes[pin]);
        spots.forEach((spot, i) => {
          expect(Math.abs(spot.x)).toBeLessThanOrEqual(wide);
          expect(Math.abs(spot.y)).toBeLessThanOrEqual(deep);
          for (let j = 0; j < i; j += 1) {
            const gap = Math.hypot(spot.x - spots[j].x, spot.y - spots[j].y);
            expect(gap).toBeGreaterThanOrEqual(BEAD_GAP - 1e-6);
          }
        });
      }
  });

  it("줄은 갈수록 구슬이 늘고, 그리는 쪽이 잡아 둔 수를 넘지 않는다", () => {
    const beads = KNOTS.map((knot) => knot.homes.length);
    expect(beads).toEqual([...beads].sort((a, b) => a - b));
    expect(beads[0]).toBe(4);
    expect(Math.max(...beads)).toBe(MOST_BEADS);
    for (const knot of KNOTS) expect(knot.cords.length).toBeLessThanOrEqual(MOST_CORDS);
  });

  it("겹쳐 놓은 구슬은 옆의 빈자리로 밀려난다", () => {
    const spots = [
      { x: 0, y: 0 },
      { x: 0.01, y: 0 },
    ];
    settle(spots, 1);
    const gap = Math.hypot(spots[1].x - spots[0].x, spots[1].y - spots[0].y);
    expect(gap).toBeGreaterThanOrEqual(BEAD_GAP);
  });

  it("고양이는 못 박힌 구슬과 손에 든 구슬은 못 치고, 친 뒤에는 꼬여 있다", () => {
    const knot = KNOTS[KNOTS.length - 1];
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const rand = seeded(seed),
        homes = layOut(knot, rand),
        spots = homes.map(({ x, y }) => ({ x, y })),
        struck = swat(knot, spots, 0, 2, rand);
      expect(struck.length).toBeGreaterThan(0);
      expect(struck.length).toBeLessThanOrEqual(2);
      expect(struck).not.toContain(0);
      for (const pin of knot.pins) expect(struck).not.toContain(pin);
      expect(countCrossings(spots, knot.cords)).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, it } from "vitest";

import { LOAD_CAP, draw, schedule, turnsFor } from "./deal";
import { GOAL, LATE_KINDS, LOAD_SHAPES, PLAIN_KINDS, TWIN_KINDS, seeded } from "./kinds";

describe("deal", () => {
  it("빨래 네 통의 켤레를 더하면 목표의 수, 무늬의 수와도 같다", () => {
    const pairs = LOAD_SHAPES.reduce((sum, shape) => sum + shape.pairs, 0);
    expect(pairs).toBe(GOAL);
    expect(PLAIN_KINDS.length).toBe(LOAD_SHAPES[0].pairs + LOAD_SHAPES[1].pairs);
    expect(TWIN_KINDS.length).toBe(LOAD_SHAPES[2].pairs);
    expect(LATE_KINDS.length).toBe(LOAD_SHAPES[3].pairs);
  });

  it("turnsFor: 첫 통은 거저 맞는 두 장으로 열고, 그다음은 '둘 보고 → 바로 짝'이다", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const turns = turnsFor(3, 1, seeded(seed), true);
      expect(turns).toEqual(["gift", "pair", "mate", "mate"]);
    }
  });

  it("schedule: gift 판은 같은 무늬 둘을 잇달아 낸다", () => {
    const socks = schedule(["solid", "dots", "check"], ["gift", "pair", "mate", "mate"], seeded(3));
    expect(socks).toHaveLength(6);
    expect(socks[0]).toBe(socks[1]);
    expect(socks[2]).not.toBe(socks[3]);
  });

  it("turnsFor: 판의 수는 늘 켤레 × 2 − pair 판의 수 (운이 판의 수를 바꾸지 않는다)", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const turns = turnsFor(5, 2, seeded(seed), false);
      const matches = turns.filter((turn) => turn !== "pair").length,
        mixes = turns.filter((turn) => turn === "mix").length;
      // mix 판은 그 뒤에 아는 짝을 맞추는 판이 하나 더 따른다
      expect(turns.length + mixes).toBe(5 * 2 - 2);
      expect(matches).toBe(5);
    }
  });

  it("turnsFor: 판의 순서가 판마다 다르다(외워서 누를 수 없다)", () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 100; seed += 1)
      orders.add(turnsFor(5, 2, seeded(seed), false).join());
    expect(orders.size).toBeGreaterThan(5);
  });

  it("schedule: 무늬마다 두 짝, 짝 없이 외울 양말은 LOAD_CAP 을 넘지 않는다", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const rng = seeded(seed),
        turns = turnsFor(5, 2, rng, false),
        socks = schedule(TWIN_KINDS, turns, rng);
      const waiting = new Set<string>();
      for (const sock of socks) {
        if (waiting.has(sock)) waiting.delete(sock);
        else waiting.add(sock);
        expect(waiting.size).toBeLessThanOrEqual(LOAD_CAP);
      }
      expect(socks).toHaveLength(10);
      expect(waiting.size).toBe(0);
    }
  });

  it("schedule: 새 무늬와 그 짝이 잇달아 나오지 않는다(우연히 맞는 일이 없다)", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const rng = seeded(seed),
        turns = turnsFor(4, 1, rng, false),
        socks = schedule(PLAIN_KINDS.slice(0, 4), turns, rng);
      let at = 0;
      for (const turn of turns) {
        if (turn !== "mate") expect(socks[at]).not.toBe(socks[at + 1]);
        at += turn === "mate" ? 1 : 2;
      }
    }
  });

  it("draw: 열려 있는 양말의 짝은 다른 것이 남아 있는 한 내지 않는다", () => {
    const pool = ["dots", "solid", "dots"] as const;
    const mutable = [...pool];
    expect(draw(mutable, "dots")).toBe("solid");
    expect(mutable).toEqual(["dots", "dots"]);
  });

  it("draw: 남은 것이 그 짝뿐이면 그것을 낸다(판이 막히지 않는다)", () => {
    const pool = ["dots" as const];
    expect(draw(pool, "dots")).toBe("dots");
    expect(pool).toHaveLength(0);
  });
});

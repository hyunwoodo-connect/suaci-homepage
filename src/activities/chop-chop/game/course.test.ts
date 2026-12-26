import { describe, expect, it } from "vitest";

import { kindAt, makeLog, rollDice } from "./course";

describe("course", () => {
  it("처음 셋은 옹이가 없다(무엇을 눌러도 쪼개진다)", () => {
    const dice = rollDice(1);
    for (let n = 0; n < 3; n += 1) expect(makeLog(n, dice)).toEqual({ kind: "plain", knot: 0 });
  });

  it("종류가 오는 차례는 판마다 같다(씨앗은 옹이의 쪽만 바꾼다)", () => {
    const one = rollDice(1),
      other = rollDice(987654);
    let differs = 0;
    for (let n = 0; n < 80; n += 1) {
      const a = makeLog(n, one),
        b = makeLog(n, other);
      expect(a.kind).toBe(b.kind);
      differs += Number(a.knot !== b.knot);
    }
    expect(differs).toBeGreaterThan(5);
  });

  it("씨앗이 같으면 같은 판이다", () => {
    const one = rollDice(42),
      again = rollDice(42);
    for (let n = 0; n < 80; n += 1) expect(makeLog(n, one)).toEqual(makeLog(n, again));
  });

  it("같은 쪽 옹이는 셋까지만 이어진다", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const dice = rollDice(seed);
      let run = 0,
        last = 0;
      for (let n = 0; n < 200; n += 1) {
        const { knot } = makeLog(n, dice);
        if (knot === 0) continue;
        run = knot === last ? run + 1 : 1;
        last = knot;
        expect(run).toBeLessThanOrEqual(3);
      }
    }
  });

  it("새 종류는 옹이 → 굵은 것 → 젖은 것 → 다람쥐 차례로 처음 나온다", () => {
    const first = (kind: string) => {
      for (let n = 0; n < 60; n += 1) if (kindAt(n) === kind) return n;
      return -1;
    };
    const order = ["knot", "thick", "wet", "squirrel"].map(first);
    expect(order[0]).toBe(3);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("차례가 끝나도 끝없이 이어진다(계속 놀기)", () => {
    for (let n = 0; n < 500; n += 1) expect(kindAt(n)).toBeTypeOf("string");
  });
});

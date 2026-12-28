import { describe, expect, it } from "vitest";

import { ORDERS, RUSH_SECONDS } from "./orders";
import type { ProductId } from "./products";
import { Round } from "./round";

const ORDER = ORDERS[0],
  ALL = ORDER.steps.map((step) => step.product),
  RUSH_MS = RUSH_SECONDS * 1000;

describe("Round", () => {
  it("네 가지를 바르면 → 사정이 한 번 바뀐다", () => {
    const round = new Round(ORDER);
    expect(round.update(ALL.slice(0, 3), 1000)).toBe(false);
    expect(round.update(ALL.slice(0, 4), 2000)).toBe(true);
    expect(round.update(ALL.slice(0, 5), 3000)).toBe(false);
    const products = round.steps.map((step) => step.product);
    expect(products).toContain(ORDER.twist.into.product);
  });

  it("바뀐 것까지 발라야 → 다 바른 것이다", () => {
    const round = new Round(ORDER);
    round.update(ALL.slice(0, 4), 0);
    expect(round.isComplete(ALL)).toBe(false);
    const after = round.steps.map((step) => step.product);
    expect(round.isComplete(after)).toBe(true);
  });

  it("막판 시간은 바뀐 때부터 줄고, 다 바르면 멈춘다", () => {
    const round = new Round(ORDER);
    expect(round.rushLeft(0)).toBeNull();
    round.update(ALL.slice(0, 4), 0);
    expect(round.rushLeft(RUSH_MS / 4)).toBeCloseTo(0.75);
    const after = round.steps.map((step) => step.product);
    round.update(after, RUSH_MS / 2);
    expect(round.rushLeft(RUSH_MS * 3)).toBeCloseTo(0.5);
  });

  it("하지 말라는 것을 바르면 → 점수가 깎인다", () => {
    const round = new Round(ORDER),
      clean = round.score(ALL, () => 100, 0),
      withAvoided: ProductId[] = [...ALL, ORDER.avoid[0]];
    expect(clean).toBe(90);
    expect(round.score(withAvoided, () => 100, 0)).toBe(82);
  });

  it("막판을 일찍 끝내면 → 점수가 더 붙는다", () => {
    const round = new Round(ORDER);
    round.update(ALL.slice(0, 4), 0);
    const after = round.steps.map((step) => step.product);
    round.update(after, RUSH_MS / 4);
    expect(round.score(after, () => 100, RUSH_MS * 3)).toBe(100);
  });
});

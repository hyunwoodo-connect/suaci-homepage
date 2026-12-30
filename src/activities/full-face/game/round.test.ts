import { describe, expect, it } from "vitest";

import { ORDERS } from "./orders";
import type { ProductId } from "./products";
import { DEADLINE_SECONDS, LAST_CALL_SECONDS, Round } from "./round";

const ORDER = ORDERS[0],
  ALL = ORDER.steps.map((step) => step.product),
  DEADLINE_MS = DEADLINE_SECONDS * 1000;

describe("Round", () => {
  it("네 가지를 바르면 → 사정이 한 번 바뀐다", () => {
    const round = new Round(ORDER);
    expect(round.update(ALL.slice(0, 3))).toBe(false);
    expect(round.update(ALL.slice(0, 4))).toBe(true);
    expect(round.update(ALL.slice(0, 5))).toBe(false);
    const products = round.steps.map((step) => step.product);
    expect(products).toContain(ORDER.twist.into.product);
  });

  it("바뀐 것까지 발라야 → 다 바른 것이다", () => {
    const round = new Round(ORDER);
    round.update(ALL.slice(0, 4));
    expect(round.isComplete(ALL)).toBe(false);
    const after = round.steps.map((step) => step.product);
    expect(round.isComplete(after)).toBe(true);
  });

  it("마감 시간은 첫 손길부터 줄고, 사진을 찍으면 멈춘다", () => {
    const round = new Round(ORDER);
    expect(round.timeLeft(0)).toBeNull();
    round.start(0);
    expect(round.timeLeft(DEADLINE_MS / 4)).toBeCloseTo(0.75);
    expect(round.timeLeft(DEADLINE_MS * 2)).toBe(0);
    round.shoot(DEADLINE_MS / 2);
    expect(round.timeLeft(DEADLINE_MS * 3)).toBeCloseTo(0.5);
  });

  it("하지 말라는 것을 바르면 → 점수가 깎인다", () => {
    const round = new Round(ORDER),
      clean = round.score(ALL, () => 100, 0),
      withAvoided: ProductId[] = [...ALL, ORDER.avoid[0]];
    expect(clean).toBe(90);
    expect(round.score(withAvoided, () => 100, 0)).toBe(82);
  });

  it("주문한 색이 아닌 가지가 있으면 → 그 수만큼 더 깎인다", () => {
    const round = new Round(ORDER);
    expect(round.score(ALL, () => 100, 0, 2)).toBe(74);
  });

  it("넉넉히 남기고 찍으면 → 덤 점수를 다 받는다", () => {
    const round = new Round(ORDER);
    round.start(0);
    expect(round.score(ALL, () => 100, DEADLINE_MS * 0.4)).toBe(100);
    expect(round.timeBonus(ALL, DEADLINE_MS * 0.4)).toBe(10);
  });

  it("더 오래 걸린 손은 → 덤을 덜 받는다", () => {
    const round = new Round(ORDER);
    round.start(0);
    expect(round.timeBonus(ALL, DEADLINE_MS * 0.7)).toBe(5);
  });

  it("하나만 남으면 → 한 번 재촉하고 마감이 당겨지지만 덤은 그대로다", () => {
    const round = new Round(ORDER),
      calledAt = DEADLINE_MS * 0.4;
    round.start(0);
    expect(round.callLast(ALL.slice(0, 5), calledAt)).toBe(false);
    expect(round.callLast(ALL.slice(0, 6), calledAt)).toBe(true);
    expect(round.callLast(ALL.slice(0, 6), calledAt)).toBe(false);
    expect(round.timeLeft(calledAt)).toBeCloseTo(LAST_CALL_SECONDS / DEADLINE_SECONDS);
    expect(round.timeLeft(calledAt + LAST_CALL_SECONDS * 1000)).toBe(0);
    expect(round.timeBonus(ALL, calledAt)).toBe(10);
  });

  it("하나를 못 바르고 찍히면 → 시간이 남았어도 덤이 없다", () => {
    const round = new Round(ORDER);
    round.start(0);
    expect(round.timeBonus(ALL.slice(0, 6), DEADLINE_MS * 0.4)).toBe(0);
  });

  it("마감이 얼마 안 남았을 때 재촉하면 → 시간이 늘지 않는다", () => {
    const round = new Round(ORDER);
    round.start(0);
    round.callLast(ALL.slice(0, 6), DEADLINE_MS * 0.95);
    expect(round.timeLeft(DEADLINE_MS * 0.95)).toBeCloseTo(0.05);
  });

  it("사진을 찍은 뒤에 하나만 남으면 → 재촉하지 않는다", () => {
    const round = new Round(ORDER);
    round.start(0);
    round.shoot(DEADLINE_MS);
    expect(round.callLast(ALL.slice(0, 6), DEADLINE_MS + 1000)).toBe(false);
  });

  it("바르다 만 것 → 칠한 만큼 받되 60점까지, 찍을 만한지 볼 때는 0점이다", () => {
    const round = new Round(ORDER),
      six = ALL.slice(0, 6);
    expect(round.marks(six, () => 88)).toEqual([88, 88, 88, 88, 88, 88, 60]);
    expect(round.finished(six, () => 88)).toEqual([88, 88, 88, 88, 88, 88, 0]);
  });

  it("마감에 찍히면 → 덤 점수가 없고, 안 바른 것은 0점이다", () => {
    const round = new Round(ORDER);
    round.start(0);
    const half = ALL.slice(0, 3),
      scoreOf = (id: ProductId) => (half.includes(id) ? 100 : 0);
    expect(round.timeBonus(ALL, DEADLINE_MS)).toBe(0);
    expect(round.marks(half, scoreOf)).toEqual([100, 100, 100, 0, 0, 0, 0]);
    expect(round.score(half, scoreOf, DEADLINE_MS)).toBe(39);
  });
});

describe("Round: 사진을 찍을 만한가", () => {
  const round = new Round(ORDER);

  it("가만히 둔 손(바른 것이 없다) → 못 찍는다", () => {
    expect(round.canShoot([0, 0, 0, 0, 0, 0, 0])).toBe(false);
  });

  it("마구 누른 손(쿠션 하나만 얻어걸렸다) → 못 찍는다", () => {
    expect(round.canShoot([100, 0, 0, 0, 0, 0, 0])).toBe(false);
    expect(round.canShoot([100, 45, 0, 0, 0, 0, 0])).toBe(false);
  });

  it("네모로 일곱 가지를 다 덮은 손(죄다 바닥 점수) → 못 찍는다", () => {
    expect(round.canShoot([20, 2, 12, 5, 16, 3, 9])).toBe(false);
  });

  it("서툴러도 제자리에 발라 본 손 → 찍는다(점수는 낮다)", () => {
    expect(round.canShoot([90, 17, 0, 16, 9, 8, 38])).toBe(true);
  });

  it("세 가지만 곱게 바르고 마감이 된 손 → 찍는다", () => {
    expect(round.canShoot([85, 60, 40, 0, 0, 0, 0])).toBe(true);
  });
});

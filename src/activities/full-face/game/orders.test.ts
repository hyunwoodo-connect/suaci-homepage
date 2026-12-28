import { describe, expect, it } from "vitest";

import { ORDERS, pickOrder, twisted } from "./orders";
import { GOAL } from "./products";

describe("orders", () => {
  it("주문마다 바를 것이 목표 수만큼이고 겹치지 않는다", () => {
    for (const order of ORDERS) {
      const products = order.steps.map((step) => step.product);
      expect(products).toHaveLength(GOAL);
      expect(new Set(products).size).toBe(GOAL);
    }
  });

  it("하지 말라는 것은 바를 것에도, 바뀐 뒤에도 없다", () => {
    for (const order of ORDERS) {
      const after = twisted(order.steps, [], order.twist).map((step) => step.product);
      for (const avoided of order.avoid) {
        expect(order.steps.map((step) => step.product)).not.toContain(avoided);
        expect(after).not.toContain(avoided);
      }
    }
  });

  it("사정이 바뀌면 → 빼라는 것이 빠지고 새것이 그 자리에 든다", () => {
    for (const order of ORDERS) {
      const after = twisted(order.steps, [], order.twist).map((step) => step.product);
      expect(after).toHaveLength(GOAL);
      expect(after).toContain(order.twist.into.product);
      expect(after).not.toContain(order.twist.out);
    }
  });

  it("빼라는 것을 이미 발랐으면 → 안 바른 마지막 것을 대신 뺀다", () => {
    const order = ORDERS[0],
      after = twisted(order.steps, ["tint"], order.twist).map((step) => step.product);
    expect(after).toContain("tint");
    expect(after).toContain("stick");
    expect(after).not.toContain("high");
  });

  it("다 발랐으면 → 그대로다", () => {
    const order = ORDERS[0],
      all = order.steps.map((step) => step.product);
    expect(twisted(order.steps, all, order.twist)).toBe(order.steps);
  });

  it("pickOrder: 방금 한 주문은 다시 내지 않는다", () => {
    for (const roll of [0, 0.2, 0.5, 0.99]) {
      expect(pickOrder("monday", roll).id).not.toBe("monday");
    }
    expect(pickOrder(null, 0).id).toBe(ORDERS[0].id);
  });
});

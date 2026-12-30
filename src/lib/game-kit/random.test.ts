import { describe, expect, it } from "vitest";

import { seeded, shuffled } from "./random";

describe("난수", () => {
  it("같은 씨앗 → 같은 차례, 0 이상 1 미만", () => {
    const one = seeded(7),
      two = seeded(7);
    for (let i = 0; i < 50; i += 1) {
      const value = one();
      expect(value).toBe(two());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("섞기 → 있는 것은 그대로, 원래 목록은 안 바뀐다", () => {
    const items = [1, 2, 3, 4, 5],
      mixed = shuffled(items, seeded(3));
    expect([...mixed].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});

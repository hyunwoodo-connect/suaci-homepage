import { describe, expect, it } from "vitest";

import { verdictOf } from "./verdict";

describe("verdictOf", () => {
  it("하지 말라는 것을 발랐으면 → 점수가 높아도 그 말이 먼저", () => {
    expect(verdictOf(95, true)).toContain("빼 달라고");
  });

  it("점수에 따라 → 다른 말", () => {
    const said = [95, 70, 30].map((score) => verdictOf(score, false));
    expect(new Set(said).size).toBe(3);
  });
});

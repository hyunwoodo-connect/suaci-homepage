import { describe, expect, it } from "vitest";

import { farewell } from "./farewell";

describe("farewell", () => {
  it("나간 시각을 분까지 적는다", () => {
    const now = new Date(2026, 11, 30, 18, 4);
    expect(farewell(now)).toContain("6:04");
  });
});

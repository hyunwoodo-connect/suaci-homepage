import { describe, expect, it } from "vitest";

import { waitingLine } from "./farewell";

describe("waitingLine", () => {
  it("넘어질 때마다 → 다른 말, 다 쓰면 처음부터", () => {
    expect(waitingLine(1)).not.toBe(waitingLine(2));
    expect(waitingLine(4)).toBe(waitingLine(1));
  });
});

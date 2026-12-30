import { describe, expect, it } from "vitest";

import { clockFace } from "./morning";

describe("morning", () => {
  it.each([
    [0, "6:55"],
    [1, "7:00"],
    [30, "9:25"],
    [205, "0:00"],
  ])("clockFace: %i개를 끄면 → %s", (count, expected) => {
    expect(clockFace(count)).toBe(expected);
  });
});

import { describe, expect, it } from "vitest";

import { namedWord } from "./words";

describe("words", () => {
  it("namedWord: 한 번에 그렸으면 → PERFECT 를 붙인다", () => {
    expect(namedWord("치킨자리", false)).toBe("치킨자리");
    expect(namedWord("치킨자리", true)).toBe("치킨자리 · PERFECT!");
  });
});

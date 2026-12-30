import { describe, expect, it } from "vitest";

import { goalWord, missWord } from "./words";

describe("goalWord", () => {
  it("셋부터는 → 연속 수", () => {
    expect(goalWord("clean", 1)).toBe("NICE!");
    expect(goalWord("clean", 4)).toBe("COMBO ×4");
  });

  it("테두리·벽을 맞고 들어가면 → 그것이 먼저", () => {
    expect(goalWord("rim", 5)).toBe("RIM IN!");
    expect(goalWord("bank", 1)).toBe("BANK SHOT!");
  });
});

describe("missWord", () => {
  it("아깝게 놓치면 → 멀리 빗나갔을 때와 다르다", () => {
    expect(missWord(true)).toBe("SO CLOSE!");
    expect(missWord(false)).toBe("MISS");
  });
});

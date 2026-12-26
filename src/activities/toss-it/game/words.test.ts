import { describe, expect, it } from "vitest";

import { goalWord, missWord } from "./words";

describe("goalWord", () => {
  it("깨끗이 들어가면 → 쏙!", () => {
    expect(goalWord("clean", 1)).toBe("쏙!");
  });

  it("셋부터는 → 연속 수", () => {
    expect(goalWord("clean", 4)).toBe("4연속!");
  });

  it("테두리·벽을 맞고 들어가면 → 그 얘기가 먼저", () => {
    expect(goalWord("rim", 5)).toBe("림 맞고 쏙");
    expect(goalWord("bank", 1)).toBe("벽 맞고 쏙?!");
  });
});

describe("missWord", () => {
  it("아깝게 놓치면 → 아까워한다", () => {
    expect(missWord(true, false, 0)).toBe("아깝!");
  });

  it("바람 부는 날 아깝게 놓치면 → 바람 탓도 한다", () => {
    expect(missWord(true, true, 2)).toBe("바람 탓");
  });

  it("멀리 빗나가면 → 딴소리", () => {
    expect(missWord(false, true, 1)).toBe("바닥 결재");
  });

  it("몇 번을 놓쳐도 → 말이 있다", () => {
    for (let nth = 0; nth < 40; nth += 1) expect(missWord(nth % 2 === 0, true, nth)).toBeTruthy();
  });
});

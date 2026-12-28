import { describe, expect, it } from "vitest";

import { GOAL, LAST, THIN_FROM, WOUND_FROM } from "./tapes";
import { boxWord, OPENING, punchline, slipWord } from "./words";

describe("words", () => {
  it("삐끗한 말은 연달아 같은 말이 나오지 않는다", () => {
    for (let count = 1; count < 12; count += 1)
      expect(slipWord(count)).not.toBe(slipWord(count + 1));
  });

  it("상자의 한마디는 판이 바뀌는 세 상자에서만", () => {
    const spoken = Array.from({ length: GOAL }, (_, i) => i).filter((i) => boxWord(i) !== null);
    expect(spoken).toEqual([THIN_FROM, WOUND_FROM, LAST]);
  });

  it("첫 상자 위의 한마디는 목표의 수(열 개)를 말한다", () => {
    expect(OPENING).toContain(`${GOAL}개`);
  });

  it("끝 화면의 한 줄은 삐끗한 수를 따라 달라진다", () => {
    const lines = new Set([punchline(0), punchline(2), punchline(9)]);
    expect(lines.size).toBe(3);
  });
});

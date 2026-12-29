import { describe, expect, it } from "vitest";

import { CAT_BOX, FRAGILE_FROM, GOAL, LAST } from "./tapes";
import { boxWord, OPENING, punchline, slipWord } from "./words";

describe("words", () => {
  it("삐끗한 말은 연달아 같은 말이 나오지 않는다", () => {
    for (let count = 1; count < 12; count += 1)
      expect(slipWord(count)).not.toBe(slipWord(count + 1));
  });

  it("상자의 한마디는 판이 바뀌는 세 상자에서만: 고양이 · 빗금 · 파손주의", () => {
    const spoken = Array.from({ length: GOAL }, (_, i) => i).filter((i) => boxWord(i) !== null);
    expect(spoken).toEqual([CAT_BOX, FRAGILE_FROM, LAST]);
  });

  it("첫 상자 위의 한마디는 목표의 수(열 개)를 말한다", () => {
    expect(OPENING).toContain(`${GOAL}개`);
  });

  it("끝 화면의 한 줄은 이번 판의 사실을 말한다: 삐끗한 수와 가장 많이 삐끗한 상자", () => {
    const at = (box: number, count: number) => {
      const slipsBy: number[] = [];
      slipsBy[box - 1] = count;
      return slipsBy;
    };
    expect(punchline(0, [])).toBe("한 번도 안 긁음, 손이 칼이네");
    expect(punchline(1, at(9, 1))).toBe("9번 상자에서 삐끗 딱 1번");
    const rushed: ("rush" | "edge")[] = [];
    rushed[8] = "rush";
    expect(punchline(1, at(9, 1), rushed)).toBe("9번 상자에서 삐끗 딱 1번, 빗금에서");
    expect(punchline(2, at(9, 2))).toBe("9번 상자에서만 삐끗 2번");
    const spread = at(8, 4);
    spread[9] = 3;
    expect(punchline(7, spread)).toBe("삐끗 7번, 8번 상자에서 4번");
  });

  it("판이 바뀌는 말: 넷째는 살살 구간을, 마지막은 손을 떼고 넘는 것을 말한다", () => {
    expect(boxWord(FRAGILE_FROM)).toContain("살살");
    expect(boxWord(LAST)).toContain("손 떼고 넘자");
  });
});

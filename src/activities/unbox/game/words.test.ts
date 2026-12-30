import { describe, expect, it } from "vitest";

import { CAT_BOX, FRAGILE_FROM, GOAL, LAST } from "./tapes";
import { boxWord } from "./words";

describe("words", () => {
  it("상자의 한 줄은 판이 바뀌는 세 상자에서만: 고양이 · 빗금 · 스티커", () => {
    const spoken = Array.from({ length: GOAL }, (_, i) => i).filter((i) => boxWord(i) !== null);
    expect(spoken).toEqual([CAT_BOX, FRAGILE_FROM, LAST]);
  });
});

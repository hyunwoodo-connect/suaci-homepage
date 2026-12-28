import { describe, expect, it } from "vitest";

import { seeded } from "./rng";
import { farewell, namedWord, slipWord } from "./words";

describe("words", () => {
  it("namedWord: 한 번에 그렸으면 그렇다고 말한다", () => {
    expect(namedWord("치킨자리", false)).toBe("치킨자리 떴다");
    expect(namedWord("치킨자리", true)).toBe("한 번에! 치킨자리 떴다");
  });

  it("farewell: 놓친 판은 몇 번 놓쳤는지 싣는다", () => {
    expect(farewell(80, 3)).toContain("세 번 놓쳤어");
    expect(farewell(45, 0)).toContain("박사");
    expect(farewell(90, 0)).toContain("한 번도 안 놓쳤어");
  });

  it("slipWord: 까닭에 맞는 말을 한다", () => {
    expect(slipWord("plane", seeded(1))).toContain("비행기");
  });
});

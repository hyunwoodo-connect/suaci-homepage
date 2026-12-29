import { describe, expect, it } from "vitest";

import { seeded } from "./rng";
import { cutsNote, cutWord, farewell, namedWord, roundNote, slipWord } from "./words";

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

  it("cutsNote: 끊긴 수를 싣는다. 안 끊겼으면 그렇다고", () => {
    expect(cutsNote(2)).toBe("끊김 2번");
    expect(cutsNote(0)).toBe("안 끊김");
  });

  it("cutWord: 무엇에 끊겼는지 말한다", () => {
    expect(cutWord("whale")).toContain("고래");
    expect(slipWord(seeded(1)).length).toBeGreaterThan(0);
  });

  it("roundNote: 가장 많이 끊은 것을 싣는다. 안 끊겼으면 그렇다고", () => {
    expect(roundNote({ plane: 1, whale: 2 }, 9)).toBe("고래한테 2번 끊김 · 반짝 9번");
    expect(roundNote({}, 12)).toBe("한 번도 안 끊김 · 반짝 12번");
  });
});

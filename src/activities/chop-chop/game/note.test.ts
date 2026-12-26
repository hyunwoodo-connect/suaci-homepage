import { describe, expect, it } from "vitest";

import { endingNote } from "./note";

describe("note", () => {
  it("한 번도 안 박히고 안 뺏겼으면 → 잡생각까지 다 팼다", () => {
    expect(endingNote({ stucks: 0, stolen: 0, bestCombo: 40 })).toBe("잡생각까지 다 팼다");
  });

  it("다람쥐에게 여러 번 뺏겼으면 → 다람쥐 이야기", () => {
    expect(endingNote({ stucks: 9, stolen: 2, bestCombo: 30 })).toContain("다람쥐");
  });

  it("자주 박혔으면 → 옹이 이야기", () => {
    expect(endingNote({ stucks: 5, stolen: 1, bestCombo: 30 })).toContain("옹이");
  });

  it("길게 이어 쪼갰으면 → 박자 이야기", () => {
    expect(endingNote({ stucks: 1, stolen: 0, bestCombo: 20 })).toContain("박자");
  });

  it("그 밖에는 → 이제 멍만 때리면 됨", () => {
    expect(endingNote({ stucks: 2, stolen: 1, bestCombo: 8 })).toBe("이제 멍만 때리면 됨");
  });

  it("어느 한 줄도 끝 화면에서 넘치지 않는다(열두 자 안팎)", () => {
    const recaps = [
      { stucks: 0, stolen: 0, bestCombo: 0 },
      { stucks: 0, stolen: 3, bestCombo: 0 },
      { stucks: 7, stolen: 0, bestCombo: 0 },
      { stucks: 1, stolen: 0, bestCombo: 25 },
      { stucks: 1, stolen: 1, bestCombo: 3 },
    ];
    for (const recap of recaps) expect(endingNote(recap).length).toBeLessThanOrEqual(13);
  });
});

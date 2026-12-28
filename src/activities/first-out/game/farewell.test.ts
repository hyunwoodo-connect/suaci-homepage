import { describe, expect, it } from "vitest";

import { calledFarewells, farewell, FAREWELLS, lostLine } from "./farewell";

const ROLLS = [0, 0.3, 0.6, 0.999];

describe("끝 화면의 한 줄", () => {
  it("전화를 안 받은 판은 어느 것이 뽑혀도 목록 안의 말이다", () => {
    for (const roll of ROLLS) expect(FAREWELLS).toContain(farewell(() => roll));
  });

  it("바로 앞 판에 나온 줄은 또 나오지 않는다", () => {
    for (const last of FAREWELLS)
      for (const roll of ROLLS) expect(farewell(() => roll, last)).not.toBe(last);
    for (const last of calledFarewells(2))
      for (const roll of ROLLS) expect(farewell(() => roll, last, 2)).not.toBe(last);
  });

  it("전화를 받은 판은 몇 통 받았는지를 싣는다", () => {
    expect(farewell(() => 0, "", 2)).toContain("전화 2통");
    expect(farewell(() => 0, "", 1)).toContain("전화 1통");
  });

  it("전화를 한 통도 안 받은 판에는 전화를 받은 판의 말이 안 나온다", () => {
    for (const roll of ROLLS) {
      const line = farewell(() => roll, "", 0);
      expect(line).not.toBe("전화 안 받으셔서 밀었어요");
      expect(line).not.toMatch(/\d통/);
    }
  });

  it("전화를 받은 판에는 전화 한 통 없이 뺐다는 말이 안 나온다", () => {
    for (const roll of ROLLS) expect(FAREWELLS).not.toContain(farewell(() => roll, "", 3));
  });

  it("작은 폰에서도 한 줄에 든다(16자 안) — 그리고 판에 박힌 칭찬이 아니다", () => {
    for (const line of [...FAREWELLS, ...calledFarewells(12)]) {
      expect(line.length).toBeLessThanOrEqual(16);
      expect(line).not.toMatch(/성공|완벽|좋아요|대단|축하/);
    }
  });

  it("전화는 없이 쿵만 한 판 → 쿵 한 수가 실린다", () => {
    expect(farewell(() => 0, "", 0, 2)).toContain("쿵 2번");
  });

  it("전화를 받은 판 → 쿵보다 전화가 먼저다", () => {
    expect(farewell(() => 0, "", 1, 4)).toContain("전화 1통");
  });
});

describe("lostLine", () => {
  it("쿵이 가장 많았던 요일을 적는다", () => {
    expect(lostLine(["월요일", "화요일", "수요일"], [0, 3, 1])).toBe("화요일 쿵 3번");
  });

  it("쿵이 없었으면 → 그것을 적는다", () => {
    expect(lostLine(["월요일", "화요일"], [0, 0])).toBe("쿵 한 번 없이");
  });
});

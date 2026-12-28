import { describe, expect, it } from "vitest";

import { farewell, FAREWELLS } from "./farewell";

describe("끝 화면의 한 줄", () => {
  it("어느 것이 뽑혀도 목록 안의 말이다", () => {
    for (const roll of [0, 0.3, 0.6, 0.999]) expect(FAREWELLS).toContain(farewell(() => roll));
  });

  it("바로 앞 판에 나온 줄은 또 나오지 않는다", () => {
    for (const last of FAREWELLS)
      for (const roll of [0, 0.3, 0.6, 0.999]) expect(farewell(() => roll, last)).not.toBe(last);
  });

  it("작은 폰에서도 한 줄에 든다(16자 안) — 그리고 판에 박힌 칭찬이 아니다", () => {
    for (const line of FAREWELLS) {
      expect(line.length).toBeLessThanOrEqual(16);
      expect(line).not.toMatch(/성공|완벽|좋아요|대단|축하/);
    }
  });
});

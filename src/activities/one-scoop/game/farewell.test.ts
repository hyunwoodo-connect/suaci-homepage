import { describe, expect, it } from "vitest";

import { farewell } from "./farewell";

describe("farewell", () => {
  it("흘린 수와 이어 맞힌 수에 따라 말이 달라진다", () => {
    expect(farewell({ seconds: 50, spilled: 0, best: 9 })).toBe("이 집 사장님이세요?");
    expect(farewell({ seconds: 50, spilled: 0, best: 2 })).toBe("한 방울도 안 흘렸네");
    expect(farewell({ seconds: 60, spilled: 1, best: 2 })).toBe("하나는 바닥이 먹었어");
    expect(farewell({ seconds: 70, spilled: 3, best: 2 })).toBe("이 정도면 1인분이지");
    expect(farewell({ seconds: 90, spilled: 7, best: 2 })).toBe("신발은 이따 닦자");
    expect(farewell({ seconds: 90, spilled: 14, best: 2 })).toContain("14개");
  });

  it("오래 걸렸으면 녹았다", () => {
    expect(farewell({ seconds: 130, spilled: 3, best: 2 })).toBe("좀 녹았는데 그게 또 맛이지");
  });
});

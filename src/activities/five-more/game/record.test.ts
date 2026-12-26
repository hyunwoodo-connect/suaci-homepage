import { afterEach, describe, expect, it } from "vitest";

import { isBest, keepBest, readBest, recordLine } from "./record";

describe("record", () => {
  afterEach(() => localStorage.clear());

  it("처음 깬 기기 → 최고 기록이 없고, 이번 것이 최고다", () => {
    expect(readBest()).toBeNull();
    expect(isBest(52.3, null)).toBe(true);
    expect(recordLine(52.3, null)).toBe("52.3초 · 내 최고 기록!");
  });

  it("더 빨리 깨면 → 최고 기록을 바꾼다", () => {
    keepBest(52.3, null);
    expect(readBest()).toBe(52.3);
    keepBest(47.1, 52.3);
    expect(readBest()).toBe(47.1);
    expect(recordLine(47.1, 52.3)).toBe("47.1초 · 내 최고 기록!");
  });

  it("더 느리면 → 그대로 두고 내 최고를 보여 준다", () => {
    keepBest(47.1, null);
    keepBest(58, 47.1);
    expect(readBest()).toBe(47.1);
    expect(recordLine(58, 47.1)).toBe("58.0초 · 내 최고 47.1초");
  });

  it("깨진 값이 남아 있으면 → 없는 것으로 본다", () => {
    localStorage.setItem("suaci.five-more.best", "빠름");
    expect(readBest()).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { BEST_KEY, readBest, recordLine, saveBest } from "./best";

describe("best", () => {
  it("처음 깬 기록을 남기고, 더 빠를 때만 바꾼다", () => {
    expect(readBest()).toBeNull();
    saveBest(52.34, readBest());
    expect(localStorage.getItem(BEST_KEY)).toBe("52.3");
    saveBest(60, readBest());
    expect(readBest()).toBe(52.3);
    saveBest(47.1, readBest());
    expect(readBest()).toBe(47.1);
  });

  it("깨진 값은 없는 것으로 본다", () => {
    localStorage.setItem(BEST_KEY, "빠름");
    expect(readBest()).toBeNull();
  });

  it("recordLine: 처음 → 첫 기록, 더 빠르면 줄인 만큼, 아니면 내 최고", () => {
    expect(recordLine(50, null)).toBe("첫 기록 · 한 입만?");
    expect(recordLine(46.8, 50)).toBe("내 최고 기록! 3.2초 줄였어");
    expect(recordLine(55.5, 50)).toBe("내 최고 50.0초 · 한 입만?");
    expect(recordLine(130, 72.3)).toBe("내 최고 1분 12.3초 · 한 입만?");
  });
});

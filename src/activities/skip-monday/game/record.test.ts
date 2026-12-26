import { describe, expect, it } from "vitest";

import { keepBest, readBest, recordLine } from "./record";

describe("내 최고 기록", () => {
  it("처음 깼다 → 첫 기록이고 그 시간이 남는다", () => {
    const before = readBest();
    keepBest(47.2, before);
    expect(before).toBeNull();
    expect(recordLine(47.2, before)).toEqual({ text: "47.2초 · 첫 기록", isNewBest: false });
    expect(readBest()).toBe(47.2);
  });

  it("더 빨리 깼다 → 신기록이라고 하고 새 시간이 남는다", () => {
    keepBest(47.2, null);
    const line = recordLine(45, 47.2);
    keepBest(45, 47.2);
    expect(line.isNewBest).toBe(true);
    expect(line.text).toBe("45.0초 · 신기록! 2.2초 당겼다");
    expect(readBest()).toBe(45);
  });

  it("더 늦게 깼다 → 내 최고를 곁에 적고, 남은 기록은 그대로다", () => {
    keepBest(45, null);
    keepBest(52.3, 45);
    expect(recordLine(52.3, 45)).toEqual({ text: "52.3초 · 내 최고 45.0초", isNewBest: false });
    expect(readBest()).toBe(45);
  });

  it("남은 값이 숫자가 아니다 → 기록이 없는 것으로 친다", () => {
    localStorage.setItem("suaci.skip-monday.best", "빠름");
    expect(readBest()).toBeNull();
  });
});

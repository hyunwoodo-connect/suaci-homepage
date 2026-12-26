import { beforeEach, describe, expect, it } from "vitest";

import { keepBest, readBest, recordLine, timeText } from "./record";

describe("record", () => {
  beforeEach(() => localStorage.clear());

  it("걸린 시간 → 소수 한 자리로 적는다", () => {
    expect(timeText(64.31)).toBe("64.3초");
    expect(timeText(104)).toBe("104.0초");
  });

  it("처음 깼다 → 첫 기록이라고 한다", () => {
    expect(recordLine(64.3, null)).toBe("첫 퇴근 기록");
  });

  it("내 최고보다 빨랐다 → 신기록과 당긴 시간", () => {
    expect(recordLine(58.2, 64.3)).toBe("신기록! 6.1초 당겼어요");
  });

  it("내 최고보다 느렸다 → 내 최고를 보여 준다", () => {
    expect(recordLine(70, 58.2)).toBe("내 최고 58.2초");
    expect(recordLine(58.2, 58.2)).toBe("내 최고 58.2초");
  });

  it("더 빠른 기록만 남긴다", () => {
    expect(readBest()).toBeNull();
    keepBest(64.3);
    expect(readBest()).toBe(64.3);
    keepBest(70);
    expect(readBest()).toBe(64.3);
    keepBest(58.2);
    expect(readBest()).toBe(58.2);
  });
});

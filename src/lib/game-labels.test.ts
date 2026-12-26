import { describe, expect, it } from "vitest";

import { recordLine, recordText } from "./game-labels";

describe("game-labels", () => {
  it("recordText: 소수 한 자리, 올리지 않고 버린다(시계와 같은 쪽)", () => {
    expect(recordText(49.4)).toBe("49.4초");
    expect(recordText(49.96)).toBe("49.9초");
    expect(recordText(72.3)).toBe("1분 12.3초");
  });

  it("recordLine: 처음 깬 판 → 견줄 줄이 없다", () => {
    expect(recordLine(49.4, undefined)).toBeNull();
  });

  it("recordLine: 더 빨랐으면 → 내 최고 기록!", () => {
    expect(recordLine(47.2, 49.4)).toBe("내 최고 기록!");
  });

  it("recordLine: 같거나 느렸으면 → 내 최고를 보인다", () => {
    expect(recordLine(49.4, 49.4)).toBe("내 최고 49.4초");
    expect(recordLine(52, 49.4)).toBe("내 최고 49.4초");
  });
});

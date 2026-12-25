import { describe, expect, it } from "vitest";

import { farewell } from "./farewell";

describe("farewell", () => {
  it.each([
    // 2026-12-22 는 화요일, 12-25 는 금요일
    ["2026-12-22T18:04:00", "오후 6:04 칼퇴"],
    ["2026-12-22T18:11:00", "오후 6:11 퇴근"],
    ["2026-12-22T21:30:00", "오후 9:30 야근 탈출"],
    ["2026-12-22T00:05:00", "오전 12:05 이건 출근인가 퇴근인가"],
    ["2026-12-22T14:00:00", "오후 2:00 마음만은 퇴근"],
    ["2026-12-25T18:04:00", "오후 6:04 금요일 퇴근"],
  ])("%s → %s", (at, expected) => {
    const now = new Date(at);
    expect(farewell(now)).toBe(expected);
  });
});

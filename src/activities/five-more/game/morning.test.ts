import { describe, expect, it } from "vitest";

import { clockFace, goodMorning } from "./morning";

describe("morning", () => {
  it.each([
    [0, "6:55"],
    [1, "7:00"],
    [30, "9:25"],
    [205, "0:00"],
  ])("clockFace: %i개를 끄면 → %s", (count, expected) => {
    expect(clockFace(count)).toBe(expected);
  });

  it.each([
    // 2026-12-27 은 일요일, 12-22 는 화요일
    ["2026-12-27T11:00:00", "심지어 진짜로"],
    ["2026-12-27T02:00:00", "지금은 새벽, 5분 말고 5시간 자"],
    ["2026-12-22T07:30:00", "진짜 알람은 껐고?"],
    ["2026-12-22T12:00:00", "알람 서른 개를 껐는데"],
    ["2026-12-22T15:00:00", "낮잠도 5분만"],
    ["2026-12-22T20:00:00", "내일 알람도 서른 개"],
    ["2026-12-22T23:10:00", "이제 진짜로 자"],
  ])("goodMorning: %s → %s", (at, expected) => {
    const now = new Date(at);
    expect(goodMorning(now)).toBe(expected);
  });
});

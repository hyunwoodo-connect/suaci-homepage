import { describe, expect, it } from "vitest";

import { lowerRatio, Pace } from "./pace";

/** gap(ms)마다 count 장을 그렸을 때 느리다고 한 횟수 */
function slowTimes(gap: number, count: number): number {
  const pace = new Pace();
  let times = 0;
  for (let i = 1; i <= count; i += 1) if (pace.isSlow(i * gap)) times += 1;
  return times;
}

describe("화면 배율", () => {
  it("제때 그리면 → 낮추지 않는다", () => {
    expect(slowTimes(16.7, 600)).toBe(0);
  });

  it("줄곧 느리면 → 모을 때마다 한 번 알린다", () => {
    expect(slowTimes(40, 185)).toBe(2);
  });

  it("가끔 튀거나 탭을 가렸다 오면 → 느린 것이 아니다", () => {
    const pace = new Pace();
    let now = 0,
      times = 0;
    for (let i = 0; i < 400; i += 1) {
      now += i % 20 === 0 ? 900 : i % 7 === 0 ? 45 : 16;
      if (pace.isSlow(now)) times += 1;
    }
    expect(times).toBe(0);
  });

  it("한 단계씩 낮아지고 1 아래로는 안 간다", () => {
    expect(lowerRatio(2)).toBe(1.5);
    expect(lowerRatio(1.5)).toBe(1.2);
    expect(lowerRatio(1)).toBe(1);
  });
});

import { describe, expect, it } from "vitest";

import { Sharpness } from "./pace";

/** 배율마다 한 장에 걸리는 시간(ms)대로 count 장을 그린 뒤의 배율 */
function after(count: number, costOf: (ratio: number) => number, top = 2): number {
  const sharp = new Sharpness(top);
  let now = 0;
  for (let i = 0; i < count; i += 1) {
    now += costOf(sharp.ratio);
    sharp.tick(now);
  }
  return sharp.ratio;
}

describe("화면 배율", () => {
  it("제때 그리면 → 낮추지 않는다", () => {
    expect(after(600, () => 16.7)).toBe(2);
  });

  it("느리고 낮추면 빨라지면 → 제때 그릴 때까지만 낮춘다", () => {
    expect(after(900, (ratio) => ratio * ratio * 12)).toBe(1.2);
  });

  it("아주 느리면 → 1 까지 낮추고 거기 머문다", () => {
    expect(after(2000, (ratio) => 20 + ratio * ratio * 20)).toBe(1);
  });

  it("절전으로 30장에 묶여 낮춰도 그대로면 → 처음 배율로 돌리고 다시 낮추지 않는다", () => {
    expect(after(2000, () => 33.3)).toBe(2);
  });

  it("처음부터 1 이면 → 그대로", () => {
    expect(after(900, () => 40, 1)).toBe(1);
  });

  it("가끔 튀거나 탭을 가렸다 오면 → 느린 것이 아니다", () => {
    const sharp = new Sharpness(2);
    let now = 0;
    for (let i = 0; i < 400; i += 1) {
      now += i % 20 === 0 ? 900 : i % 7 === 0 ? 45 : 16;
      sharp.tick(now);
    }
    expect(sharp.ratio).toBe(2);
  });
});

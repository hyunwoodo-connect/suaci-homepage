import { describe, expect, it } from "vitest";

import type { Stride } from "./gentle";
import { GENTLE_SPEED, speedOf, stride } from "./gentle";

// 초당 speed 로 seconds 동안, every 초마다 손길이 온다
function glide(speed: number, seconds: number, every = 0.016): Stride[] {
  let strides: Stride[] = [];
  for (let at = 0; at <= seconds; at += every) strides = stride(strides, at, speed * at);
  return strides;
}

describe("gentle — 살살 구간의 빠르기", () => {
  it("한 자리만으로는 빠르기가 없다(0)", () => {
    expect(speedOf([])).toBe(0);
    expect(speedOf(stride([], 1, 50))).toBe(0);
  });

  it("고르게 그은 손의 빠르기는 그 빠르기 그대로다", () => {
    expect(speedOf(glide(120, 1))).toBeCloseTo(120, 0);
    expect(speedOf(glide(400, 1))).toBeCloseTo(400, 0);
  });

  it("오래된 자리는 잊는다: 빨리 긋다가 천천히 그으면 금세 천천히로 읽힌다", () => {
    let strides = glide(400, 0.5);
    const from = strides[strides.length - 1];
    for (let k = 1; k <= 20; k += 1)
      strides = stride(strides, from.at + k * 0.016, from.along + 100 * k * 0.016);
    expect(speedOf(strides)).toBeCloseTo(100, 0);
  });

  it("화면이 끊겨 움직임이 한꺼번에 와도(0.2초 만에 한 번) 천천히 그은 손은 천천히로 읽힌다", () => {
    const strides = stride(glide(100, 0.5), 0.7, 100 * 0.7);
    expect(speedOf(strides)).toBeLessThan(GENTLE_SPEED);
  });

  it("같은 때에 몰려 온 작은 움직임 둘은 끝없이 빠른 것이 아니다", () => {
    const strides = stride(stride(stride([], 1, 100), 1.016, 102), 1.016, 104);
    expect(speedOf(strides)).toBeLessThan(GENTLE_SPEED);
  });

  it("한 번에 휙 긋는 손은 사이가 아무리 짧아도 빠르다", () => {
    const strides = stride(stride([], 1, 100), 1.001, 200);
    expect(speedOf(strides)).toBeGreaterThan(GENTLE_SPEED);
  });
});

import { describe, expect, it } from "vitest";

import { popPitch } from "./tune";

describe("tune", () => {
  it("첫 방울은 본디 음이고, 오르는 폭은 일곱 반음을 넘지 않는다", () => {
    const pitches = Array.from({ length: 60 }, (_, i) => popPitch(i + 1));
    expect(popPitch(1)).toBe(1);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(2 ** (7 / 12));
    expect(Math.min(...pitches)).toBe(1);
  });

  it("아무리 길게 이어도 같은 음이 연달아 나오지 않는다", () => {
    for (let chain = 1; chain < 200; chain += 1) {
      expect(popPitch(chain + 1)).not.toBe(popPitch(chain));
    }
  });
});

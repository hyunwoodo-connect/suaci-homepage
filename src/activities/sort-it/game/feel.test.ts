import { describe, expect, it } from "vitest";

import { pitchOf } from "./feel";

describe("pitchOf", () => {
  it("처음 맞힌 것은 제 음", () => {
    expect(pitchOf(1)).toBe(1);
  });

  it("이어 맞힐수록 오르다가 한 옥타브에서 머문다", () => {
    expect(pitchOf(3)).toBeGreaterThan(pitchOf(2));
    expect(pitchOf(8)).toBeCloseTo(2);
    expect(pitchOf(40)).toBeCloseTo(2);
  });

  it("꼭대기에 닿은 뒤에도 위의 네 음을 되풀이해 오른다", () => {
    expect(pitchOf(9)).toBeLessThan(pitchOf(10));
    expect(pitchOf(12)).toBeCloseTo(2);
    expect(pitchOf(13)).toBeCloseTo(pitchOf(9));
  });

  it("도움받아 넣은 것(이어 맞힌 수 0)도 제 음으로 난다", () => {
    expect(pitchOf(0)).toBe(1);
  });
});

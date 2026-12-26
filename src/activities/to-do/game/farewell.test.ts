import { describe, expect, it } from "vitest";

import { PUNCHLINE, recapLine } from "./farewell";

const usual = { torn: 72, misses: 2, bestChain: 5, seconds: 70 };

describe("to-do farewell", () => {
  it("한 번도 안 놓쳤다 → 그걸 자랑한다", () => {
    expect(recapLine({ ...usual, misses: 0 })).toBe("한 번도 안 놓치고 72장 뗐으니");
  });

  it("길게 이어 뗐다 → 그 수를 말한다", () => {
    expect(recapLine({ ...usual, bestChain: 14 })).toBe("한 번에 14장 우수수 뗐으니");
  });

  it("많이 놓쳤다 → 그래도 다 뗐다고 한다", () => {
    expect(recapLine({ ...usual, misses: 7 })).toBe("7번 놓쳤지만 어쨌든 다 뗐으니");
  });

  it("빨리 깼다 → 걸린 초를 말한다", () => {
    expect(recapLine({ ...usual, seconds: 41.4 })).toBe("41초 만에 다 뗐으니");
  });

  it("보통 판 → 뗀 장수를 말한다", () => {
    expect(recapLine(usual)).toBe("포스트잇 72장 다 뗐으니");
  });

  it("어느 줄이든 → 큰 글로 이어 읽힌다", () => {
    expect(`${recapLine(usual)} ${PUNCHLINE}`).toBe("포스트잇 72장 다 뗐으니 한 걸로 치자");
  });
});

import { describe, expect, it } from "vitest";

import { PUNCHLINE, recapLine } from "./farewell";

const usual = { torn: 72, misses: 2, bestChain: 5, seconds: 70 };

describe("to-do farewell", () => {
  it("한 번도 안 놓쳤다 → 그걸 자랑한다", () => {
    expect(recapLine({ ...usual, misses: 0 })).toBe("한 번도 안 놓치고 72장 뗐으니");
  });

  it("길게 이어 뗐다 → 그 수를 말한다", () => {
    expect(recapLine({ ...usual, bestChain: 31 })).toBe("한 번에 31장 우수수 뗐으니");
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

  it("이 게임에서 흔한 길이(20장쯤)로 이어 뗐다 → 자랑거리가 아니다", () => {
    expect(recapLine({ ...usual, bestChain: 20 })).toBe("포스트잇 72장 다 뗐으니");
  });

  it("어느 줄이든 → 끝말과 이어 읽힌다", () => {
    expect(`${recapLine(usual)} ${PUNCHLINE}`).toBe("포스트잇 72장 다 뗐으니 한 걸로 치자");
  });
});

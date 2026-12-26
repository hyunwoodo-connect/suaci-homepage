import { describe, expect, it } from "vitest";

import { bestNote, waitingLine, walkNote } from "./farewell";

describe("walkNote", () => {
  it("한 번도 안 넘어졌다 → 산책한 만큼 끌려갔다", () => {
    expect(walkNote({ seconds: 62, meters: 688, hits: 0 })).toBe("산책 690m, 끌려감 690m");
  });

  it("빨리, 안 넘어지고 → 발이 땅에 안 닿았다", () => {
    expect(walkNote({ seconds: 45, meters: 500, hits: 0 })).toContain("발이 땅에 안 닿음");
  });

  it("넘어진 수에 따라 → 다른 말", () => {
    const notes = [1, 2, 5, 9].map((hits) => walkNote({ seconds: 80, meters: 800, hits }));
    expect(new Set(notes).size).toBe(4);
  });
});

describe("bestNote", () => {
  it("처음 깼거나 더 빨랐다 → 최고 기록", () => {
    expect(bestNote(47.4, null)).toBe("최고 기록! · 집엔 언제 가?");
    expect(bestNote(45, 47.4)).toContain("최고 기록!");
  });

  it("더 느렸다 → 내 최고를 보여 준다", () => {
    expect(bestNote(52.3, 45.1)).toBe("내 최고 45.1초 · 집엔 언제 가?");
  });
});

describe("waitingLine", () => {
  it("넘어질 때마다 → 다른 말, 다 쓰면 처음부터", () => {
    expect(waitingLine(1)).not.toBe(waitingLine(2));
    expect(waitingLine(6)).toBe(waitingLine(1));
  });
});

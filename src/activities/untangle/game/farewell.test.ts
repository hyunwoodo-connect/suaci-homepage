import { describe, expect, it } from "vitest";

import { punchline } from "./farewell";

describe("끝 화면의 한 줄", () => {
  it("한 번도 헛옮기지 않았으면 그것을 말한다", () => {
    expect(punchline({ moves: 22, par: 22, swats: 0, helped: 0 })).toContain("안 헤맸는데");
  });

  it("반짝임을 따라 푼 판에는 안 헤맸다고 하지 않는다", () => {
    expect(punchline({ moves: 22, par: 22, swats: 0, helped: 7 })).not.toContain("안 헤맸는데");
    expect(punchline({ moves: 22, par: 22, swats: 0, helped: 1 })).not.toContain("안 헤맸는데");
  });

  it("고양이가 쳤으면 고양이 이야기를 한다", () => {
    expect(punchline({ moves: 26, par: 22, swats: 2, helped: 0 })).toContain("고양이");
  });

  it("여러 번 막혔으면 겨우 풀었다고 한다", () => {
    expect(punchline({ moves: 30, par: 22, swats: 0, helped: 4 })).toContain("겨우");
  });

  it("많이 옮겼으면 몇 번인지 말한다", () => {
    expect(punchline({ moves: 50, par: 22, swats: 0, helped: 0 })).toContain("50번");
  });

  it("어느 쪽이든 끝은 또 꼬였다 — 좁은 화면의 한 줄에 들어간다", () => {
    const lines = [
      punchline({ moves: 22, par: 22, swats: 0, helped: 0 }),
      punchline({ moves: 26, par: 22, swats: 2, helped: 0 }),
      punchline({ moves: 30, par: 22, swats: 0, helped: 4 }),
      punchline({ moves: 150, par: 22, swats: 0, helped: 0 }),
      punchline({ moves: 25, par: 22, swats: 0, helped: 0 }),
    ];
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line).toMatch(/또 꼬였다$/);
      expect(line.length).toBeLessThanOrEqual(18);
    }
  });
});

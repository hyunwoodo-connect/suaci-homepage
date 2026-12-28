import { describe, expect, it } from "vitest";

import { farewell, WAVE_LINES } from "./farewell";
import { WAVES } from "./rules";

describe("끝 화면의 한 줄", () => {
  it("한 번도 안 박고 양말도 안 먹었으면 그것을 말한다", () => {
    expect(farewell({ bonks: 0, socksEaten: 0 })).toContain("한 번도 안 박았다");
  });

  it("양말을 먹었으면 박은 수보다 양말이 먼저다", () => {
    expect(farewell({ bonks: 20, socksEaten: 3 })).toContain("양말 3짝");
    expect(farewell({ bonks: 0, socksEaten: 1 })).toContain("양말 한 짝");
  });

  it("박은 수가 그대로 나온다 — 다음 판에 줄일 숫자다", () => {
    expect(farewell({ bonks: 4, socksEaten: 0 })).toContain("4번 박았다");
    expect(farewell({ bonks: 15, socksEaten: 0 })).toContain("15번 박았다");
  });

  it("묶음마다 한 줄이 있다(첫 묶음은 말이 없다)", () => {
    expect(WAVE_LINES).toHaveLength(WAVES);
    expect(WAVE_LINES[0]).toBe("");
    for (const line of WAVE_LINES.slice(1)) expect(line.length).toBeGreaterThan(0);
  });
});

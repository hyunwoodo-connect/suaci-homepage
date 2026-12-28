import { describe, expect, it } from "vitest";

import { farewell, recapLine, WAVE_LINES } from "./farewell";
import { WAVES } from "./rules";

describe("끝 화면의 한 줄", () => {
  it("한 번도 안 박고 양말도 안 먹었으면 그것을 말한다", () => {
    expect(farewell({ bonks: 0, socksEaten: 0, bumps: 0 })).toContain("한 번도 안 박았다");
  });

  it("양말을 먹었으면 박은 수보다 양말이 먼저다", () => {
    expect(farewell({ bonks: 20, socksEaten: 3, bumps: 0 })).toContain("양말 3짝");
    expect(farewell({ bonks: 0, socksEaten: 1, bumps: 0 })).toContain("양말 한 짝");
  });

  it("박은 수가 그대로 나온다 — 다음 판에 줄일 숫자다", () => {
    expect(farewell({ bonks: 4, socksEaten: 0, bumps: 0 })).toContain("4번 박았다");
    expect(farewell({ bonks: 15, socksEaten: 0, bumps: 0 })).toContain("15번 박았다");
  });

  it("공을 여러 번 찼으면(또는 박은 것 없이 공만 찼으면) 공 이야기를 한다", () => {
    expect(farewell({ bonks: 5, socksEaten: 0, bumps: 3 })).toContain("공을 3번");
    expect(farewell({ bonks: 0, socksEaten: 0, bumps: 1 })).toContain("공을 1번");
    expect(farewell({ bonks: 5, socksEaten: 0, bumps: 1 })).toContain("5번 박았다");
  });

  it("이번 판의 숫자 한 줄: 박음과 양말은 늘, 공은 부딪혔을 때만", () => {
    expect(recapLine({ bonks: 3, socksEaten: 1, bumps: 0 })).toBe("박음 3번 · 양말 1짝");
    expect(recapLine({ bonks: 0, socksEaten: 0, bumps: 2 })).toBe("박음 0번 · 양말 0짝 · 공 2번");
  });

  it("묶음마다 한 줄이 있다(첫 묶음은 말이 없다)", () => {
    expect(WAVE_LINES).toHaveLength(WAVES);
    expect(WAVE_LINES[0]).toBe("");
    for (const line of WAVE_LINES.slice(1)) expect(line.length).toBeGreaterThan(0);
  });
});

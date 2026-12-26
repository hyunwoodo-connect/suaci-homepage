import { describe, expect, it } from "vitest";

import { farewell } from "./note";

describe("farewell", () => {
  it("고양이를 여러 번 건드렸다 → 그 횟수를 말한다", () => {
    expect(farewell({ seconds: 80, scolds: 5, best: 12 })).toBe("고양이한테 5번 혼났는데");
  });
  it("한 번도 안 건드리고 빨리 깼다 → 손가락 얘기", () => {
    expect(farewell({ seconds: 44, scolds: 0, best: 20 })).toBe("손가락에 불은 났는데");
  });
  it("길게 이어 터뜨렸다 → 연속 수", () => {
    expect(farewell({ seconds: 70, scolds: 1, best: 41 })).toBe("쉬지 않고 41연속. 그런데");
  });
  it("오래 걸렸다 → 아껴 터뜨렸다", () => {
    expect(farewell({ seconds: 130, scolds: 2, best: 9 })).toBe("아껴 가며 다 터뜨렸는데");
  });
  it("고양이를 안 건드렸다 → 고양이 얘기", () => {
    expect(farewell({ seconds: 75, scolds: 0, best: 9 })).toBe("고양이도 안 깨웠는데");
  });
  it("그 밖 → 기본 한 줄", () => {
    expect(farewell({ seconds: 75, scolds: 2, best: 9 })).toBe("뽁뽁이는 다 터졌는데");
  });
});

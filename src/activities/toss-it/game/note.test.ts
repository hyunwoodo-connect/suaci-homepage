import { describe, expect, it } from "vitest";

import { recapLine } from "./note";

describe("recapLine", () => {
  const base = { throws: 20, misses: 8, bestCombo: 2, catHits: 0 };

  it("하나도 안 흘렸으면 → 그걸 알아준다", () => {
    expect(recapLine({ ...base, throws: 12, misses: 0, bestCombo: 12 })).toBe("한 장도 안 흘리고");
  });

  it("고양이를 두 번 넘게 맞혔으면 → 고양이 얘기", () => {
    expect(recapLine({ ...base, catHits: 3 })).toBe("고양이를 3번 맞히긴 했지만");
  });

  it("길게 연달아 넣었으면 → 그 수", () => {
    expect(recapLine({ ...base, bestCombo: 6 })).toBe("6장 연속으로 쏙쏙쏙");
  });

  it("많이 흘렸으면 → 바닥 얘기", () => {
    expect(recapLine({ ...base, misses: 15 })).toBe("바닥에 15장 흘리긴 했지만");
  });

  it("별일 없었으면 → 던진 수", () => {
    expect(recapLine(base)).toBe("20장 던진 끝에");
  });
});

import { describe, expect, it } from "vitest";

import { recapLine } from "./note";

const base = { mistakes: 2, scares: 0, bestCombo: 9, sorted: 36 };

describe("recapLine", () => {
  it("고양이를 여러 번 버릴 뻔했으면 그 얘기부터", () => {
    expect(recapLine({ ...base, scares: 2 })).toBe("고양이 2번 놀람. 택배는 또 왔다");
  });

  it("하나도 안 틀렸으면 칭찬하고 택배로 받는다", () => {
    expect(recapLine({ ...base, mistakes: 0, bestCombo: 36 })).toBe(
      "하나도 안 틀렸다. 택배는 또 왔다",
    );
  });

  it("고양이를 한 번 버릴 뻔했으면", () => {
    expect(recapLine({ ...base, scares: 1 })).toBe("고양이는 못 버린다. 택배는 또 왔다");
  });

  it("많이 틀렸으면 통이 뱉은 수를", () => {
    expect(recapLine({ ...base, mistakes: 7 })).toBe("통이 7번 뱉었다. 택배는 또 왔다");
  });

  it("길게 이어 맞혔으면 그 수를", () => {
    expect(recapLine({ ...base, bestCombo: 23 })).toBe("23개 연달아 휙휙. 택배는 또 왔다");
  });

  it("그 밖에는 비운 수를", () => {
    expect(recapLine(base)).toBe("36개 다 비웠다. 택배는 또 왔다");
  });

  it("어느 줄이든 택배로 끝나고, 좁은 화면에서 한 줄에 들어가는 길이다", () => {
    const cases = [base, { ...base, scares: 3 }, { ...base, scares: 1 }, { ...base, mistakes: 0 }];
    const more = [
      { ...base, mistakes: 12 },
      { ...base, bestCombo: 38 },
    ];
    for (const recap of [...cases, ...more]) {
      const line = recapLine(recap);
      expect(line).toMatch(/택배는 또 왔다$/);
      expect(line.length).toBeLessThanOrEqual(22);
    }
  });
});

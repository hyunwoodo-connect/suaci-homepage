import { describe, expect, it } from "vitest";

import { recapLine } from "./note";

const base = { mistakes: 2, scares: 0, bestCombo: 9, sorted: 44 };

describe("recapLine", () => {
  it("고양이를 여러 번 버릴 뻔했으면 그 얘기부터", () => {
    expect(recapLine({ ...base, scares: 2 })).toBe("고양이를 2번 버릴 뻔했지만, 다 비웠다");
  });

  it("하나도 안 틀렸으면 칭찬하고 택배로 받는다", () => {
    expect(recapLine({ ...base, mistakes: 0, bestCombo: 44 })).toBe(
      "하나도 안 틀렸다. 근데 택배가 또 왔다",
    );
  });

  it("고양이를 한 번 버릴 뻔했으면", () => {
    expect(recapLine({ ...base, scares: 1 })).toBe("고양이는 재활용이 아니었다");
  });

  it("많이 틀렸으면 통이 뱉은 수를", () => {
    expect(recapLine({ ...base, mistakes: 7 })).toBe("통이 7번 뱉었지만, 다 비웠다");
  });

  it("길게 이어 맞혔으면 그 수를", () => {
    expect(recapLine({ ...base, bestCombo: 23 })).toBe("23개를 연달아 휙휙. 근데 택배가 또 왔다");
  });

  it("그 밖에는 비운 수를", () => {
    expect(recapLine(base)).toBe("44개 다 비웠다. 근데 택배가 또 왔다");
  });
});

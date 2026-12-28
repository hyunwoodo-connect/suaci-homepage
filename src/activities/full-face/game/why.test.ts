import { describe, expect, it } from "vitest";

import type { Part } from "./grade";
import { NO_FLAW, whyOf } from "./why";

const part = (over: Partial<Part>): Part => ({
  side: 0,
  column: 0,
  columns: 4,
  row: 0,
  rows: 1,
  isTall: false,
  size: 10,
  ...over,
});

describe("whyOf", () => {
  it("덜 채운 조각 → 품목과 자리로 말한다", () => {
    expect(whyOf("brow", { kind: "gap", part: part({}) })).toBe("왼쪽 눈썹 바깥이 비었어요");
    expect(whyOf("brow", { kind: "gap", part: part({ side: 1, column: 0 }) })).toBe(
      "오른쪽 눈썹 안쪽이 비었어요",
    );
  });

  it("세로로 긴 자리 → 위·가운데·아래", () => {
    const low = part({ isTall: true, column: 3 });
    expect(whyOf("high", { kind: "gap", part: low })).toBe("콧대 아래가 비었어요");
  });

  it("입술 → 왼쪽·오른쪽과 위·아래", () => {
    const lower = part({ side: 1, rows: 2, row: 1, columns: 3 });
    expect(whyOf("stick", { kind: "gap", part: lower })).toBe("입술 오른쪽 아래가 비었어요");
  });

  it("밖에 묻은 것 → 어느 쪽으로 나갔는지", () => {
    const below = { kind: "spill", at: { side: 0, where: "below" } } as const;
    expect(whyOf("eye", below)).toBe("왼쪽 섀도가 눈동자 쪽으로 내려왔어요");
    expect(whyOf("stick", below)).toBe("립스틱이 아래로 삐져나갔어요");
  });

  it("색이 틀렸으면 색을, 흠이 없으면 칭찬을", () => {
    expect(whyOf("tint", { kind: "tone" })).toBe("틴트가 주문한 색이 아니에요");
    expect(whyOf("tint", null)).toBe(NO_FLAW);
  });
});

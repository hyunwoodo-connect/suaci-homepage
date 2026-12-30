import { describe, expect, it } from "vitest";

import { NO_FLAW, whyOf } from "./why";

describe("whyOf", () => {
  it("흠이 없으면 → PERFECT", () => {
    expect(whyOf("tint", "틴트", null)).toBe(NO_FLAW);
  });

  it("좌우가 있는 것은 어느 쪽인지, 하나뿐인 것은 이름만", () => {
    const flaw = { kind: "spill", at: { side: 0, where: "below" } } as const;
    expect(whyOf("cheek", "블러셔", flaw)).toBe("왼쪽 블러셔: 밖으로 번졌어요");
    expect(whyOf("stick", "립스틱", flaw)).toBe("립스틱: 밖으로 번졌어요");
  });

  it("다른 색 → 주문한 색이 아니라고", () => {
    expect(whyOf("tint", "틴트", { kind: "tone" })).toBe("틴트: 주문한 색이 아니에요");
  });
});

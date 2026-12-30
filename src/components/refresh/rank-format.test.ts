import { describe, expect, it } from "vitest";

import { formatRankValue } from "./rank-format";

describe("formatRankValue", () => {
  it("반올림하면 60초가 되는 기록 → 분으로 넘긴다", () => {
    const shown = [59.96, 5999.96, 83.4].map((value) => formatRankValue("seconds", value));
    expect(shown).toEqual(["1:00.0", "100:00.0", "1:23.4"]);
  });
});

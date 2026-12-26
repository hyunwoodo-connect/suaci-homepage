import { describe, expect, it } from "vitest";

import { TEUM_GOAL } from "./goal";
import { DEFAULT_MAP } from "./game/maps";

describe("TEUM_GOAL", () => {
  it("시작 화면의 물풍선 수 → 기본 지도에서 먹으면 성공인 수와 같다", () => {
    expect(TEUM_GOAL.count).toBe(DEFAULT_MAP.waterBalloonGoal);
  });

  it("먹으면 성공인 수 → 여섯 개, 지도에 뜬 물풍선(스물여섯 개)보다 적다", () => {
    const afloat = DEFAULT_MAP.waterBalloons?.length ?? 0;
    expect([TEUM_GOAL.count, afloat]).toEqual([6, 26]);
  });
});

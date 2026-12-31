import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { ISLE_MAP } from "../maps/isle";
import { from } from "../world/sphere";
import { drawAbsent } from "./waterBalloons";

const list = (ISLE_MAP.waterBalloons ?? []).map((spot) => ({
  v: from(spot.dist, spot.bear),
  alt: spot.alt,
}));

describe("drawAbsent — 판마다 새로 뜨는 물풍선", () => {
  it("세 마을에 다섯씩 뜨고, 출발 자리 앞의 것은 늘 뜬다", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const absent = drawAbsent(list, 5, seeded(seed));
      expect(absent.filter((isAbsent) => !isAbsent)).toHaveLength(15);
      for (const [i, { alt }] of list.entries()) if (alt < 3) expect(absent[i]).toBe(false);
    }
  });

  it("판마다 뜨는 자리가 다르고, 목표 수는 한 마을로 채워지지 않는다", () => {
    expect(drawAbsent(list, 5, seeded(1))).not.toEqual(drawAbsent(list, 5, seeded(2)));
    expect(ISLE_MAP.waterBalloonGoal).toBeGreaterThan(5);
    expect(ISLE_MAP.waterBalloonGoal).toBeLessThan(15);
  });
});

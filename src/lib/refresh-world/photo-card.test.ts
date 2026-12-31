import { describe, expect, it } from "vitest";

import { cropOf } from "./photo-card";

describe("photo-card", () => {
  it("넓은 화면 → 높이를 다 쓰고 가운데를 자른다", () => {
    const crop = cropOf(2000, 1000, 0.8);
    expect([crop.x, crop.y, crop.width, crop.height]).toEqual([600, 0, 800, 1000]);
  });

  it("긴 폰 화면 → 폭을 다 쓰고 화면 밖으로 나가지 않는다", () => {
    const crop = cropOf(400, 800, 0.8);
    expect([crop.x, crop.width, crop.height]).toEqual([0, 400, 500]);
    expect(crop.y).toBeGreaterThanOrEqual(0);
    expect(crop.y + crop.height).toBeLessThanOrEqual(800);
  });
});

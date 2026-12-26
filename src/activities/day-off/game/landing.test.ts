import { expect, it } from "vitest";

import { GLIDE_SECONDS, LAND_Y, SKID_SECONDS, descentAt, planApproach } from "./landing";

it("날던 자리에서 끊김 없이 내려와 섬에 선다", () => {
  const approach = planApproach(300, 4.2, 10),
    start = descentAt(approach, 0),
    end = descentAt(approach, GLIDE_SECONDS + SKID_SECONDS + 1);
  expect(start.x).toBeCloseTo(300);
  expect(start.y).toBeCloseTo(4.2);
  expect(start.isDown).toBe(false);
  expect(end.x).toBeCloseTo(approach.stopAt);
  expect(end.y).toBe(LAND_Y);
  expect(end.isStopped).toBe(true);
  let last = start;
  for (let t = 0.02; t < GLIDE_SECONDS + SKID_SECONDS + 0.5; t += 0.02) {
    const now = descentAt(approach, t);
    // 뒤로 가거나 튀지 않는다
    expect(now.x).toBeGreaterThanOrEqual(last.x);
    expect(now.x - last.x).toBeLessThan(0.25);
    expect(Math.abs(now.y - last.y)).toBeLessThan(0.08);
    last = now;
  }
});

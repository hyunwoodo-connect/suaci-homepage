import { describe, expect, it } from "vitest";

import { seeded } from "./rng";
import { WRONG_HIT } from "./round";
import { SHAPES } from "./shapes";
import { STAGES, buildSky, cloudAt, isHidden, lineUp, planeAt, stageAt, starAt } from "./sky";
import { PHONE_ARENA, gap, gapToLine } from "./view";

const WIDE_ARENA = { w: 1.8, h: 1 };

describe("sky", () => {
  it("lineUp: 여덟 별자리, 겹치지 않고 배우는 둘이 앞에 온다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const shapes = lineUp(seeded(seed)),
        ids = new Set(shapes.map((shape) => shape.id));
      expect(shapes).toHaveLength(STAGES.length);
      expect(ids.size).toBe(shapes.length);
      expect(shapes.slice(0, 2).every((shape) => shape.tier === 0)).toBe(true);
    }
  });

  it("모든 모양: 긋는 길이 아직 안 이은 별을 스치지 않는다(세로·가로 화면, 뒤집고 돌려도)", () => {
    for (const arena of [PHONE_ARENA, WIDE_ARENA])
      for (const shape of SHAPES)
        for (let seed = 1; seed <= 12; seed += 1) {
          const sky = buildSky(shape, STAGES[7], arena, seeded(seed)),
            seen = new Set<number>([sky.path[0]]);
          for (let i = 1; i < sky.path.length; i += 1) {
            const from = sky.stars[sky.path[i - 1]],
              to = sky.stars[sky.path[i]];
            sky.stars.forEach((star, index) => {
              if (seen.has(index) || index === sky.path[i]) return;
              const room = gapToLine(star, from, to);
              // 흐르는 별 둘의 폭과 떨리는 손의 여유를 빼고도 엉뚱한 별에 닿지 않는다
              expect(room, `${shape.id} ${i}`).toBeGreaterThan(WRONG_HIT + 0.03 * 2 + 0.03);
            });
            seen.add(sky.path[i]);
          }
        }
  });

  it("모든 모양: 별이 긋는 자리 안에 있고 서로 떨어져 있다", () => {
    for (const shape of SHAPES) {
      const sky = buildSky(shape, STAGES[0], PHONE_ARENA, seeded(3));
      sky.stars.forEach((star, i) => {
        expect(star.x).toBeGreaterThan(0);
        expect(star.x).toBeLessThan(PHONE_ARENA.w);
        expect(star.y).toBeGreaterThan(0);
        expect(star.y).toBeLessThan(PHONE_ARENA.h);
        for (let j = 0; j < i; j += 1) expect(gap(star, sky.stars[j])).toBeGreaterThan(0.2);
      });
    }
  });

  it("비행기: 어느 별에서도 떨어져 난다(흐르는 별이어도)", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const sky = buildSky(SHAPES[8], STAGES[7], PHONE_ARENA, seeded(seed));
      for (const plane of sky.planes)
        for (let now = 0; now < plane.period; now += 100) {
          const at = planeAt(plane, now);
          sky.stars.forEach((_, i) => {
            expect(gap(at, starAt(sky, i, now))).toBeGreaterThan(0.11);
          });
        }
    }
  });

  it("구름: 가운데에 든 별은 가려지고, 지나가면 다시 보인다", () => {
    const sky = buildSky(SHAPES[2], STAGES[4], PHONE_ARENA, seeded(5)),
      [cloud] = sky.clouds;
    let hidden = 0,
      shown = 0;
    for (let now = 0; now < cloud.period; now += 200) {
      const center = cloudAt(cloud, PHONE_ARENA, now);
      expect(center.y).toBe(cloud.y);
      if (sky.stars.some((_, i) => isHidden(sky, i, now))) hidden += 1;
      else shown += 1;
    }
    expect(shown).toBeGreaterThan(0);
    expect(hidden + shown).toBeGreaterThan(10);
  });

  it("stageAt: 배우는 둘은 벌이 없고, 여덟을 넘으면 뒤쪽 셋을 돈다", () => {
    expect(stageAt(0).isFree).toBe(true);
    expect(stageAt(1).isFree).toBe(true);
    expect(stageAt(2).isFree).toBe(false);
    expect(stageAt(8)).toBe(STAGES[5]);
    expect(stageAt(11)).toBe(STAGES[5]);
    expect(stageAt(0).peek).toBe(0);
    expect(stageAt(2).peek).toBe(2);
  });
});

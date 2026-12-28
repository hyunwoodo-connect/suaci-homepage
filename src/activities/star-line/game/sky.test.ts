import { describe, expect, it } from "vitest";

import { seeded } from "./rng";
import { WRONG_HIT } from "./round";
import { SHAPES } from "./shapes";
import { STAGES, WARN_MS, buildSky, lineUp, passerAt, passerDue, restLonger, stageAt } from "./sky";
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

  it("지나가는 것: 긋는 자리 밖에서 들어와 선 하나는 건너고, 다 건너면 쉰다", () => {
    for (let seed = 1; seed <= 30; seed += 1)
      for (const stage of STAGES.slice(2)) {
        const sky = buildSky(SHAPES[8], stage, PHONE_ARENA, seeded(seed));
        expect(sky.passers.length).toBe(stage.passers.length);
        for (const passer of sky.passers) {
          const isOutside = (at: { x: number; y: number }) =>
            at.x < 0 || at.x > PHONE_ARENA.w || at.y < 0 || at.y > PHONE_ARENA.h;
          expect(isOutside(passer.from)).toBe(true);
          expect(isOutside(passer.to)).toBe(true);
          const isCrossing = sky.path.some((star, i) => {
            if (i === 0) return false;
            const a = sky.stars[sky.path[i - 1]],
              b = sky.stars[star],
              middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            return [a, b, middle].some((at) => gapToLine(at, passer.from, passer.to) < 0.3);
          });
          expect(isCrossing).toBe(true);
          expect(passerAt(passer, passer.departAt - 1)).toBeNull();
          expect(passerAt(passer, passer.departAt + passer.crossMs / 2)).not.toBeNull();
          expect(passerAt(passer, passer.departAt + passer.crossMs + 10)).toBeNull();
        }
      }
  });

  it("지나가는 것: 한 떼로 지나간 뒤 다 같이 쉰다 → 그 단의 틈만큼 하늘이 빈다", () => {
    const stage = STAGES[7],
      sky = buildSky(SHAPES[8], stage, PHONE_ARENA, seeded(3)),
      ends = sky.passers.map((passer) => passer.departAt + passer.crossMs),
      waveEnd = Math.max(...ends);
    for (let now = waveEnd + 10; now < waveEnd + stage.calm - 10; now += 50)
      expect(sky.passers.every((passer) => passerAt(passer, now) === null)).toBe(true);
    const back = waveEnd + stage.calm + 100;
    expect(sky.passers.some((passer) => passerAt(passer, back) !== null)).toBe(true);
    expect(stage.calm).toBeGreaterThan(WARN_MS);
  });

  it("restLonger: 선을 끊으면 다음 떼가 그만큼 늦게 온다(서로의 박자는 그대로)", () => {
    const sky = buildSky(SHAPES[8], STAGES[7], PHONE_ARENA, seeded(3)),
      [lead, second] = sky.passers,
      now = lead.departAt + 300,
      before = passerDue(lead, lead.departAt + lead.crossMs + 1),
      apart = second.departAt - lead.departAt;
    restLonger(sky, now, 4000);
    expect(passerDue(lead, lead.departAt + lead.crossMs + 1)).toBeCloseTo(before + 4000, 0);
    expect(second.departAt - lead.departAt).toBe(apart);
  });

  it("stageAt: 배우는 둘은 벌도 지나가는 것도 없고, 여덟을 넘으면 뒤쪽 셋을 돈다", () => {
    expect(stageAt(0).isFree).toBe(true);
    expect(stageAt(1).isFree).toBe(true);
    expect(stageAt(0).passers.length + stageAt(1).passers.length).toBe(0);
    expect(stageAt(2).isFree).toBe(false);
    expect(stageAt(8)).toBe(STAGES[5]);
    expect(stageAt(11)).toBe(STAGES[5]);
  });
});

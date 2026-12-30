import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { WRONG_HIT } from "./round";
import { SHAPES } from "./shapes";
import { STAGES, TRAIN_MOST, buildSky, easeSky, lineUp, passerAt, stageAt } from "./sky";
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
        for (const passer of sky.passers) {
          const isOutside = (at: { x: number; y: number }) =>
            at.x < 0 || at.x > PHONE_ARENA.w || at.y < 0 || at.y > PHONE_ARENA.h;
          expect(isOutside(passer.from)).toBe(true);
          expect(isOutside(passer.to)).toBe(true);
          expect(passerAt(passer, passer.departAt - 1)).toBeNull();
          expect(passerAt(passer, passer.departAt + passer.crossMs / 2)).not.toBeNull();
          if (passer.rest > 20)
            expect(passerAt(passer, passer.departAt + passer.crossMs + 10)).toBeNull();
        }
      }
  });

  it("지나가는 길: 긋는 순서의 뒤쪽 선을 건넌다 → 별자리가 뜨면 첫 선은 바로 그을 수 있다", () => {
    let early = 0,
      rear = 0,
      all = 0;
    for (const shape of SHAPES.filter((one) => one.tier > 0))
      for (let seed = 1; seed <= 8; seed += 1)
        for (const stage of STAGES.slice(2)) {
          const sky = buildSky(shape, stage, PHONE_ARENA, seeded(seed)),
            [lead] = sky.passers;
          all += 1;
          // 그 단의 첫 길은 맨 뒤 세 선 가운데서부터 건넌다
          if (lead.crossed[0] >= sky.path.length - 1 - 3) rear += 1;
          if (sky.passers.some((passer) => passer.crossed.includes(0))) early += 1;
        }
    expect(rear / all).toBeGreaterThan(0.55);
    expect(early / all).toBeLessThan(0.25);
  });

  it("지나가는 것: 같은 길로 줄지어, 그 단의 박자마다 하나씩 지나간다. 두 길이 같은 선을 건너는 일은 드물다", () => {
    let shared = 0,
      all = 0;
    for (let seed = 1; seed <= 30; seed += 1)
      for (const stage of STAGES.slice(2)) {
        const sky = buildSky(SHAPES[8], stage, PHONE_ARENA, seeded(seed)),
          lanes = new Map<object, typeof sky.passers>();
        for (const passer of sky.passers) {
          const train = lanes.get(passer.from) ?? [];
          lanes.set(passer.from, [...train, passer]);
        }
        expect(lanes.size).toBe(stage.passers.length);
        const seen: number[] = [];
        for (const train of lanes.values()) {
          expect(train.length).toBeLessThanOrEqual(TRAIN_MOST);
          const [lead, next] = train,
            lap = lead.crossMs + lead.rest;
          expect(lap / train.length).toBeGreaterThanOrEqual(stage.beat - 1);
          if (next) expect(next.departAt - lead.departAt).toBeCloseTo(lap / train.length, 3);
          all += 1;
          if (lead.crossed.some((line) => seen.includes(line))) shared += 1;
          seen.push(...lead.crossed);
        }
      }
    expect(shared / all).toBeLessThan(0.2);
  });

  it("easeSky: 지나가는 것이 작아지고 느려진다. 지금 있는 자리는 그대로다", () => {
    const sky = buildSky(SHAPES[8], STAGES[4], PHONE_ARENA, seeded(3)),
      [lead] = sky.passers,
      now = lead.departAt + lead.crossMs / 3,
      before = passerAt(lead, now),
      { r, crossMs } = lead;
    easeSky(sky, now);
    const after = passerAt(lead, now);
    expect(lead.r).toBeLessThan(r);
    expect(lead.crossMs).toBeGreaterThan(crossMs);
    expect(after?.x).toBeCloseTo(before?.x ?? 0, 5);
    expect(after?.y).toBeCloseTo(before?.y ?? 0, 5);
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

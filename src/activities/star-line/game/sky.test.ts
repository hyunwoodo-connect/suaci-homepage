import { describe, expect, it } from "vitest";

import { isOneStroke } from "./graph";
import { seeded } from "./rng";
import { CORE, REACH, SKY_RADIUS, STAGES, distanceToSegment, drawSky, fits, skyLuck } from "./sky";
import { readRoute } from "./testing/players";

const seeds = Array.from({ length: 80 }, (_, i) => i + 1);
/** 틀마다 여러 씨앗으로 지은 별자리 */
const skies = STAGES.map((spec) => seeds.map((seed) => drawSky(spec, seeded(seed))));

describe("별자리 짓기", () => {
  it("어느 씨앗이든 한 번에 그려지는 모양만 나온다(깰 수 없는 판이 없다)", () => {
    for (const sky of skies.flat()) {
      expect(isOneStroke(sky.stars.length, sky.lines, sky.oneWay)).toBe(true);
      expect(readRoute(sky)).toHaveLength(sky.lines.length + 1);
    }
  });

  it("같은 자리의 별자리는 선·별·홀수 별의 수와 운이 같은 틀 안이다(유독 쉬운 판이 없다)", () => {
    skies.forEach((made, stage) => {
      for (const sky of made) expect(fits(sky, STAGES[stage])).toBe(true);
    });
  });

  it("굴곡: 선은 줄지 않고 3 에서 11 로 는다 · 첫 별자리는 막힐 수 없다", () => {
    const counts = STAGES.map((spec) => spec.lines);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[counts.length - 1]).toBeGreaterThan(counts[0] * 3);
    expect(STAGES[0]).toMatchObject({ odd: 0, luck: [1, 1] });
  });

  it("굴곡: 처음 둘만 배우는 별자리 · 4번째부터 일방통행 · 5번째부터 시작 별을 안 알려 준다 · 마지막 둘은 하늘이 돈다", () => {
    const from = (isOn: (spec: (typeof STAGES)[number]) => boolean) =>
      STAGES.map((spec) => (isOn(spec) ? "o" : "-")).join("");
    expect(from((spec) => spec.isForgiving)).toBe("oo------");
    expect(from((spec) => spec.oneWay > 0)).toBe("---ooooo");
    expect(from((spec) => !spec.isHinted)).toBe("----oooo");
    expect(from((spec) => spec.spin !== 0)).toBe("------oo");
  });

  it("배우는 별자리는 아무렇게나 그어도 막히지 않는다(운 1)", () => {
    skies.forEach((made, stage) => {
      if (!STAGES[stage].isForgiving) return;
      for (const sky of made) expect(skyLuck(sky)).toBe(1);
    });
  });

  it("5번째부터는 갈림길을 아무렇게나 고르면 넷에 셋은 막힌다(운 0.25 아래) — 생각해야 그려진다", () => {
    skies.forEach((made, stage) => {
      if (stage < 4) return;
      for (const sky of made) expect(skyLuck(sky)).toBeLessThanOrEqual(0.25 + 1e-9);
    });
  });

  it("일방통행 선의 수는 틀대로이고, 시작할 수 있는 별은 하나나 둘이다", () => {
    skies.forEach((made, stage) => {
      for (const sky of made) {
        expect(sky.oneWay.filter(Boolean)).toHaveLength(STAGES[stage].oneWay);
        if (STAGES[stage].odd === 2) expect([1, 2]).toContain(sky.starts.length);
      }
    });
  });

  it("별은 화면의 원 안에 들고, 서로 손가락 둘이 겹치지 않을 만큼 떨어져 있다", () => {
    for (const { stars } of skies.flat())
      stars.forEach((star, index) => {
        expect(Math.hypot(star.x, star.y)).toBeLessThanOrEqual(SKY_RADIUS + 1e-9);
        for (const other of stars.slice(index + 1))
          expect(Math.hypot(star.x - other.x, star.y - other.y)).toBeGreaterThan(REACH * 2);
      });
  });

  it("선을 곧게 따라가면 남의 별을 건드리지 않는다(틈이 손가락 떨림보다 넓다)", () => {
    for (const { stars, lines } of skies.flat())
      for (const [a, b] of lines)
        stars.forEach((star, index) => {
          if (index === a || index === b) return;
          expect(distanceToSegment(star, stars[a], stars[b])).toBeGreaterThan(CORE * 2);
        });
  });

  it("씨앗이 다르면 모양이 다르다(두 번째 판이 같지 않다)", () => {
    const last = skies[STAGES.length - 1].map((sky) => JSON.stringify(sky.stars));
    expect(new Set(last).size).toBeGreaterThan(seeds.length * 0.9);
  });

  it("난수가 한쪽으로 쏠려도 별자리는 나온다(못 지으면 늘 지어지는 씨앗으로 짓는다)", () => {
    for (const spec of STAGES) {
      const sky = drawSky(spec, () => 0);
      expect(fits(sky, spec)).toBe(true);
    }
    // 틀마다 TRIES 번을 다 헛돌고 나서야 짓는다 — 바쁜 기계에서도 시간 안에 들게 넉넉히 준다
  }, 30000);
});

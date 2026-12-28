import { describe, expect, it } from "vitest";

import { dealWeek } from "./deal";
import { BAY_HALF, DAYS, MAKES, OVER } from "./rules";

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("dealWeek", () => {
  it("날마다 정해진 수의 차가 나오고, 꼭 끼는 차(버스)는 늘 낀다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const week = dealWeek(seeded(seed));
      for (const [at, shift] of week.entries()) {
        const kinds = shift.jobs.map((job) => job.kind);
        expect(kinds).toHaveLength(DAYS[at].count);
        for (const kind of DAYS[at].must) expect(kinds).toContain(kind);
      }
    }
  });

  it("차들은 겹치지 않고 한 줄로 선다: 넘친 차가 닿는 자리 뒤에 다음 차의 꽁무니", () => {
    for (const shift of dealWeek(seeded(3)))
      for (const [at, job] of shift.jobs.entries()) {
        const next = shift.jobs[at + 1];
        if (!next) continue;
        const reach = job.bay + BAY_HALF + OVER + MAKES[job.kind].long / 2,
          rear = next.from - MAKES[next.kind].long / 2;
        expect(rear).toBeGreaterThan(reach);
      }
  });

  it("하루에 미는 거리의 합 → 같은 차들이면 판마다 같다", () => {
    const sums = [1, 2, 3, 4].map((seed) => {
      const monday = dealWeek(seeded(seed))[0];
      return monday.jobs.reduce((sum, job) => sum + job.bay - job.from, 0);
    });
    for (const sum of sums) expect(sum).toBeCloseTo(sums[0], 5);
  });

  it("월요일은 높은 턱, 화요일 첫 차만 낮은 턱, 금요일은 뒤의 두 대가 굴러온다", () => {
    const week = dealWeek(seeded(7));
    expect(week[0].jobs.map((job) => job.stop)).toEqual(["tall", "tall"]);
    expect(week[1].jobs.map((job) => job.stop)).toEqual(["low", "none", "none"]);
    expect(week[4].jobs.map((job) => job.isRunaway)).toEqual([false, true, true]);
  });

  it("판마다 차와 빈 칸의 자리가 다르고, 오르막과 빗길은 수·목 사이에서 자리를 바꾼다", () => {
    const hills = new Set<number>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const week = dealWeek(seeded(seed * 100003));
      hills.add(week.findIndex((shift) => shift.ground.slope > 0));
    }
    expect([...hills].sort()).toEqual([2, 3]);
    expect(dealWeek(seeded(1))[1].jobs[0].bay).not.toBe(dealWeek(seeded(2))[1].jobs[0].bay);
  });
});

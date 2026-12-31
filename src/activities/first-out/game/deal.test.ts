import { describe, expect, it } from "vitest";

import { dealWeek, spareSlots } from "./deal";
import { FIRST_TWIST, MAKES, OVER, TWISTS } from "./rules";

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
        const kinds = shift.jobs.map((job) => job.kind),
          twist = at === 0 ? FIRST_TWIST : TWISTS.find((it) => it.says === shift.says);
        expect(kinds).toHaveLength(twist?.count ?? 0);
        for (const kind of twist?.must ?? []) expect(kinds).toContain(kind);
      }
    }
  });

  it("차들은 겹치지 않고 한 줄로 선다: 넘친 차가 닿는 자리 뒤에 다음 차의 꽁무니", () => {
    for (const shift of dealWeek(seeded(3)))
      for (const [at, job] of shift.jobs.entries()) {
        const next = shift.jobs[at + 1];
        if (!next) continue;
        const reach = job.bay + job.half + OVER + MAKES[job.kind].long / 2,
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

  it("월요일 첫 차만 높은 턱이고, 나머지 네 가지 일은 화~금에 한 번씩 온다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const week = dealWeek(seeded(seed)),
        rest = week.slice(1);
      expect(week[0].jobs.map((job) => job.stop)).toEqual(["tall", "none"]);
      expect(rest.filter((shift) => shift.jobs[0].stop === "low")).toHaveLength(1);
      expect(rest.filter((shift) => shift.ground.slope > 0)).toHaveLength(1);
      expect(rest.filter((shift) => shift.ground.grip < 5)).toHaveLength(1);
      const rolling = rest.filter((shift) => shift.jobs.some((job) => job.isRunaway));
      expect(rolling).toHaveLength(1);
      expect(rolling[0].jobs.map((job) => job.isRunaway)).toEqual([false, true, true]);
    }
  });

  it("옆 칸들은 겹치지 않고, 치운 차는 늘 제 칸의 한가운데로 들어간다", () => {
    for (let seed = 1; seed <= 20; seed += 1)
      for (const { jobs, gate } of dealWeek(seeded(seed))) {
        const bays = jobs.map((job) => job.bay),
          spare = spareSlots(bays, -7, gate, 2.7),
          slots = [...bays, ...spare].sort((a, b) => a - b);
        expect(spare.length).toBeGreaterThan(2);
        for (const [at, slot] of slots.slice(1).entries())
          expect(slot - slots[at]).toBeGreaterThanOrEqual(2.7 - 1e-6);
      }
  });

  it("판마다 차와 빈 칸의 자리가 다르고, 오르막은 화~금 어디에나 온다", () => {
    const hills = new Set<number>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const week = dealWeek(seeded(seed * 100003));
      hills.add(week.findIndex((shift) => shift.ground.slope > 0));
    }
    expect([...hills].sort()).toEqual([1, 2, 3, 4]);
    expect(dealWeek(seeded(1))[1].jobs[0].bay).not.toBe(dealWeek(seeded(2))[1].jobs[0].bay);
  });
});

import { describe, expect, it } from "vitest";

import { dealWeek } from "./deal";
import { kickOf, reachOf } from "./push";
import { BAY_HALF, DAYS, MAKES } from "./rules";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

describe("dealWeek", () => {
  it("날마다 정해진 차들이 나온다(차례만 섞인다)", () => {
    const week = dealWeek(seeded(11));
    for (const [at, shift] of week.entries()) {
      const kinds = shift.jobs.map((job) => job.kind).sort(),
        wanted = [...DAYS[at].cars].sort();
      expect(kinds).toEqual(wanted);
    }
  });

  it("차들은 겹치지 않고 한 줄로 선다: 앞차의 빈 칸 끝 뒤에 다음 차의 꽁무니", () => {
    for (let seed = 1; seed < 30; seed += 1)
      for (const shift of dealWeek(seeded(seed)))
        for (const [at, job] of shift.jobs.entries()) {
          const next = shift.jobs[at + 1],
            front = job.bay + BAY_HALF + MAKES[job.kind].long / 2,
            wall = next ? next.from - MAKES[next.kind].long / 2 : shift.gate;
          expect(job.bay).toBeGreaterThan(job.from + BAY_HALF);
          expect(wall).toBeGreaterThanOrEqual(front - 1e-9);
        }
  });

  it("오르막의 빈 칸 → 있는 힘껏 한 번 밀어 닿는 거리 안", () => {
    for (let seed = 1; seed < 30; seed += 1) {
      const shift = dealWeek(seeded(seed))[2];
      for (const job of shift.jobs) {
        const most = reachOf(kickOf(1, MAKES[job.kind].mass), shift.ground);
        expect(job.bay - job.from).toBeLessThan(most);
      }
    }
  });

  it("월요일 → 굴러오는 차가 없고, 금요일 → 뒤의 두 대가 굴러온다", () => {
    const week = dealWeek(seeded(5));
    expect(week[0].jobs.some((job) => job.isRunaway)).toBe(false);
    expect(week[4].jobs.map((job) => job.isRunaway)).toEqual([false, true, true]);
  });

  it("판마다 빈 칸의 자리가 다르다", () => {
    const one = dealWeek(seeded(1))[1].jobs.map((job) => job.bay),
      other = dealWeek(seeded(2))[1].jobs.map((job) => job.bay);
    expect(one).not.toEqual(other);
  });
});

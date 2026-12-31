import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { CLOCK_OUT_GOAL } from "../goal";
import { FLOORS, REST_GAP, basement, drawFloors } from "./floors";
import type { Floor } from "./floors";
import { reachOf } from "./gaze";
import { startRound, stepRound } from "./round";

const BASEMENTS = Array.from({ length: 24 }, (_, i) => basement(i + 1));
const DRAWN = Array.from({ length: 30 }, (_, i) => drawFloors(seeded(i + 1))).flat();
const DT = 1 / 60;

/** 앞을 내다보고 걷는 사람: 지금 걸어도 되면 걷고, 눈이 곧 닿으면 숨는다. 걸린 시간(초), 못 깨면 null */
function finishTime(floor: Floor): number | null {
  const round = startRound(floor);
  for (let t = 0; t < 120; t += DT) {
    // 얕게 베낀다(판정은 gazes 를 새로 만들고 catches 만 고쳐 쓴다) — 깊게 베끼면 다른 테스트와 같이 돌 때 5초를 넘긴다
    const next = { ...round, catches: [...round.catches] };
    // 반응할 틈만큼 앞까지 걸어 보고 들키지도 멈춰 서지도 않으면 걷는다
    let isSafe = true;
    for (let k = 0; k < 24 && isSafe; k += 1) {
      stepRound(next, true, DT);
      isSafe = next.mode !== "caught" && next.seenFor === 0 && !next.isBalking;
    }
    stepRound(round, isSafe, DT);
    if (round.mode === "arrived") return t;
  }
  return null;
}

describe("floors", () => {
  it("층의 수 → 시작 화면이 적는 도장 수와 같다", () => {
    expect(FLOORS).toHaveLength(CLOCK_OUT_GOAL.count);
  });

  it("판마다 → 눈의 차례와 박자가 다르고, 배우는 5층은 같다", () => {
    const one = drawFloors(seeded(1)),
      other = drawFloors(seeded(2));
    expect(one[0]).toEqual(other[0]);
    expect(one.slice(1)).not.toEqual(other.slice(1));
  });

  it("눈들이 닿는 토막 → 서로 틈을 두고 떨어져 있고, 입구와 엘리베이터에는 닿지 않는다", () => {
    for (const floor of [...FLOORS, ...BASEMENTS, ...DRAWN]) {
      let edge = 0;
      for (const w of floor.watchers) {
        const reach = reachOf(w);
        expect(reach.from - edge).toBeGreaterThanOrEqual(REST_GAP - 1e-6);
        edge = reach.to;
      }
      expect(floor.length).toBeGreaterThan(edge);
    }
  });

  it("앞을 보고 걷는 사람 → 모든 층을 들키지 않고 40초 안에 지난다", () => {
    for (const floor of [...FLOORS, ...BASEMENTS, ...DRAWN]) {
      const seconds = finishTime(floor);
      expect(seconds, floor.label).not.toBeNull();
      expect(seconds, floor.label).toBeLessThan(40);
    }
  });
});

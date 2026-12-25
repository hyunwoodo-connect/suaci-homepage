import { describe, expect, it } from "vitest";

import { TILL_LIME_GOAL } from "../goal";
import { LIME_TIER, berriesOf, radiusOf } from "./fruits";
import { CRATE_HEIGHT, addFruit } from "./physics";
import type { Round, RoundEvent } from "./round";
import { DROP_GAP, SHAKES, brimOf, dropAt, shakeCrate, startRound, stepRound } from "./round";
import { fewestDrops } from "./supply";

const DT = 1 / 60;

function run(round: Round, seconds: number, each: () => void = () => {}): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each();
    events.push(...stepRound(round, DT));
  }
  return events;
}

/** 두 멜론을 붙여 라임 하나를 만든다 */
function addMelons(round: Round) {
  const r = radiusOf(LIME_TIER - 1);
  // 상자보다 넓으니 조금 겹쳐 비스듬히 놓는다
  addFruit(round.world, LIME_TIER - 1, -0.5, r);
  addFruit(round.world, LIME_TIER - 1, 0.5, r + 0.9);
}

/** 상자 가운데에 선을 넘도록 한 줄로 쌓아 재워 둔다 */
function stack(round: Round, tiers: number[]) {
  let y = 0;
  for (const tier of tiers) {
    y += radiusOf(tier);
    const body = addFruit(round.world, tier, 0, y);
    body.isAsleep = true;
    body.hasLanded = true;
    y += radiusOf(tier);
  }
  expect(y).toBeGreaterThan(CRATE_HEIGHT);
}

const spilled = (e: RoundEvent) => (e.type === "spill" ? e.bodies.map((b) => b.tier) : []);

describe("round", () => {
  it("첫 두 알을 같은 자리에 놓는다 → 합쳐져 다음 과일이 된다", () => {
    const round = startRound(1);
    dropAt(round, 0);
    run(round, DROP_GAP + 0.1);
    dropAt(round, 0);
    const types = run(round, 1.2).map((e) => e.type);
    expect(types).toContain("merge");
  });

  it("쉬지 않고 누른다 → 정해진 틈보다 빨리 떨어지지 않는다", () => {
    const round = startRound(2);
    const drops = run(round, 10, () => dropAt(round, 0)).filter((e) => e.type === "drop");
    expect(drops.length).toBeLessThanOrEqual(Math.floor(10 / DROP_GAP) + 1);
  });

  it("집는 중에 놓는다 → 집자마자 마지막에 겨눈 자리에 떨어진다", () => {
    const round = startRound(3);
    dropAt(round, 0);
    run(round, 0.2);
    dropAt(round, -0.5);
    dropAt(round, 0.7);
    run(round, DROP_GAP);
    expect(round.drops).toBe(2);
    expect(round.world.bodies[1].x).toBeCloseTo(0.7, 1);
  });

  it("라임이 된다 → 세고, 잠깐 뒤 상자를 떠난다", () => {
    const round = startRound(4);
    addMelons(round);
    const types = run(round, 2).map((e) => e.type);
    expect(round.limes).toBe(1);
    expect(types.indexOf("pick")).toBeGreaterThan(types.indexOf("lime"));
    expect(round.world.bodies).toHaveLength(0);
  });

  it("선을 넘은 채 쌓인다 → 작은 것만 쏟아지고 큰 것과 라임의 수는 남는다", () => {
    const round = startRound(5);
    round.limes = 1;
    stack(round, [5, 4, 1]);
    expect(run(round, 4).flatMap(spilled)).toEqual([1]);
    expect(round.world.bodies.map((b) => b.tier)).toEqual([5, 4]);
    expect(round.limes).toBe(1);
  });

  it("큰 것만 남아 선을 넘는다 → 그중 하나는 쏟아져 판이 막히지 않는다", () => {
    const round = startRound(6);
    stack(round, [5, 4, 3]);
    expect(run(round, 4).flatMap(spilled)).toEqual([3]);
    expect(brimOf(round)).toBe(0);
  });

  it("흔든다 → 정해진 수만큼만 되고 자던 과일이 깬다", () => {
    const round = startRound(7);
    addFruit(round.world, 2, 0, radiusOf(2)).isAsleep = true;
    expect(shakeCrate(round)).toBe(true);
    expect(shakeCrate(round)).toBe(false);
    run(round, 1);
    expect(round.world.bodies[0].hasLanded).toBe(true);
    for (let i = 1; i < SHAKES; i += 1) {
      expect(shakeCrate(round)).toBe(true);
      run(round, 1);
    }
    expect(shakeCrate(round)).toBe(false);
  });
});

describe("30초 하한", () => {
  it("가장 좋은 차례로 한 알도 버리지 않아도 → 떨어뜨리는 데만 30초가 넘는다", () => {
    const berries = TILL_LIME_GOAL.count * berriesOf(LIME_TIER);
    const seconds = (fewestDrops(berries) - 1) * DROP_GAP;
    expect(seconds).toBeGreaterThan(33);
  });

  it("쉬지 않고 가운데만 두드린다 → 열 판 모두 30초를 넘긴다", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const round = startRound(seed);
      let seconds = 0;
      while (round.limes < TILL_LIME_GOAL.count && seconds < 300) {
        dropAt(round, 0);
        stepRound(round, DT);
        seconds += DT;
      }
      expect(seconds).toBeGreaterThan(33);
      expect(seconds).toBeLessThan(300);
    }
  });
});

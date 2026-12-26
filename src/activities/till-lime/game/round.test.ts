import { describe, expect, it } from "vitest";

import { TILL_LIME_GOAL } from "../goal";
import { LIME_TIER, berriesOf, radiusOf } from "./fruits";
import { aimsAtTwin, openTwins } from "./aim";
import { CRATE_HEIGHT, addFruit, landingY } from "./physics";
import type { Round, RoundEvent } from "./round";
import {
  DROP_GAP,
  MISS_GAP,
  SHAKES,
  brimOf,
  dropAt,
  missGapOf,
  shakeCrate,
  startRound,
  stepRound,
} from "./round";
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
    stack(round, [5, 4, 1, 0]);
    expect(run(round, 4).flatMap(spilled)).toEqual([0, 1]);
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

/** 바닥에 재워 둔 과일 하나 */
function rest(round: Round, tier: number, x: number) {
  const body = addFruit(round.world, tier, x, radiusOf(tier));
  body.isAsleep = true;
  body.hasLanded = true;
  return body;
}

const misses = (events: RoundEvent[]) => events.filter((e) => e.type === "miss");

/** 배우는 동안(처음 몇 알)을 지난 판 */
function seasoned(seed: number): Round {
  const round = startRound(seed);
  round.drops = 10;
  return round;
}

describe("빗맞힘", () => {
  it("짝이 드러나 있는데 딴 데 놓는다 → 그 과일은 튕겨 나가고 손이 한참 빈다", () => {
    const round = seasoned(11);
    rest(round, round.held, -0.9);
    dropAt(round, 0.9);
    const events = run(round, 1.5);
    expect(misses(events)).toHaveLength(1);
    expect(round.world.bodies).toHaveLength(1);
    expect(round.misses).toBe(1);
    // 놓고 MISS_GAP 이 지나야 다음 것을 놓을 수 있다
    expect(round.gap).toBeGreaterThan(0);
    run(round, MISS_GAP - 1.5 + 0.1);
    expect(round.gap).toBe(0);
  });

  it("짝에 겨눠 놓는다 → 합쳐지고 빗맞힘이 아니다", () => {
    const round = seasoned(12);
    rest(round, round.held, -0.9);
    dropAt(round, -0.9);
    const types = run(round, 1.5).map((e) => e.type);
    expect(types).toContain("merge");
    expect(types).not.toContain("miss");
    expect(round.misses).toBe(0);
  });

  it("짝이 없다 → 어디에 놓아도 빗맞힘이 아니다", () => {
    const round = seasoned(13);
    rest(round, round.held + 1, -0.9);
    dropAt(round, 0.9);
    expect(misses(run(round, 1.5))).toHaveLength(0);
    expect(round.world.bodies).toHaveLength(2);
  });

  it("짝이 다른 과일에 덮여 있다 → 맞힐 수 없으니 빗맞힘이 아니다", () => {
    const round = seasoned(14);
    const twin = rest(round, round.held, -0.9);
    const lid = addFruit(round.world, 4, -0.9, twin.y + twin.r + radiusOf(4));
    lid.isAsleep = true;
    lid.hasLanded = true;
    dropAt(round, 0.9);
    expect(misses(run(round, 1.5))).toHaveLength(0);
  });

  it("딴 데 놓았지만 굴러가 짝에 닿는다 → 봐준다", () => {
    const round = seasoned(15);
    const tier = round.held,
      r = radiusOf(tier),
      wide = radiusOf(5);
    // 벽에 붙은 짝 옆에 멜론이 있다. 멜론의 비탈에 놓으면 굴러 내려가 짝에 닿는다
    const twin = rest(round, tier, -1.2 + r),
      melon = rest(round, 5, twin.x + r + wide + 0.3);
    const at = melon.x - wide - r + 0.2;
    expect(aimsAtTwin(round.world, tier, at)).toBe(false);
    dropAt(round, at);
    const types = run(round, 1.5).map((e) => e.type);
    expect(types).toContain("merge");
    expect(types).not.toContain("miss");
  });

  it("처음 몇 알 → 짝을 두고 딴 데 놓아도 봐준다(배우는 중)", () => {
    const round = startRound(18);
    rest(round, round.held, -0.9);
    dropAt(round, 0.9);
    expect(misses(run(round, 1.5))).toHaveLength(0);
    expect(round.world.bodies).toHaveLength(2);
  });

  it("거듭 빗맞힌다 → 손이 비는 시간이 길어지다 멈춘다", () => {
    const round = startRound(16);
    const first = missGapOf(round);
    round.misses = 2;
    expect(missGapOf(round)).toBeGreaterThan(first);
    round.misses = 50;
    expect(missGapOf(round)).toBeLessThanOrEqual(6);
  });

  it("쏟아지는 동안 누른다 → 잊지 않고, 밑판이 닫히면 그 자리에 떨어진다", () => {
    const round = startRound(17);
    stack(round, [5, 4, 3]);
    while (round.spills === 0) stepRound(round, DT);
    dropAt(round, -0.8);
    run(round, 0.5);
    expect(round.drops).toBe(0);
    run(round, 3);
    expect(round.drops).toBe(1);
  });
});

/** 보고 놓는 사람: 짝이 드러나 있으면 그 위에, 없으면 가장 낮은 자리에 */
function lookAndDrop(round: Round) {
  const [twin] = openTwins(round.world, round.held);
  if (twin) return dropAt(round, twin.x);
  const r = radiusOf(round.held);
  let lowest = 0;
  for (let x = -1; x <= 1; x += 0.25) {
    if (landingY(round.world, x, r) < landingY(round.world, lowest, r)) lowest = x;
  }
  dropAt(round, lowest);
}

/** pace 초마다 choose 로 놓아 라임 둘까지 걸린 시간(초) */
function playOut(seed: number, pace: number, choose: (round: Round) => void): number {
  const round = startRound(seed);
  let seconds = 0,
    wait = 0;
  while (round.limes < TILL_LIME_GOAL.count && seconds < 300) {
    wait -= DT;
    if (round.gap === 0 && round.queued === null && wait <= 0) {
      choose(round);
      wait = pace;
    }
    stepRound(round, DT);
    seconds += DT;
  }
  return seconds;
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

describe("연타", () => {
  const seeds = Array.from({ length: 9 }, (_, i) => i + 1);

  it("가운데만 쉬지 않고 두드린다 → 1.4초에 하나씩 보고 놓는 사람보다 25% 넘게 늦다", () => {
    const spam = seeds.map((seed) => playOut(seed, 0, (round) => dropAt(round, 0)));
    const aimed = seeds.map((seed) => playOut(seed, 1.4, lookAndDrop));
    expect(median(spam)).toBeGreaterThan(median(aimed) * 1.25);
  }, 30_000);

  it("쉬지 않고 보고 놓는다(사람은 못 한다) → 그래도 30초를 넘긴다", () => {
    for (const seed of seeds) expect(playOut(seed, 0, lookAndDrop)).toBeGreaterThan(30);
  }, 30_000);
});

describe("30초 하한", () => {
  it("가장 좋은 차례로 한 알도 버리지 않아도 → 떨어뜨리는 데만 30초가 넘는다", () => {
    const berries = TILL_LIME_GOAL.count * berriesOf(LIME_TIER);
    const seconds = (fewestDrops(berries) - 1) * DROP_GAP;
    expect(seconds).toBeGreaterThan(30);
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

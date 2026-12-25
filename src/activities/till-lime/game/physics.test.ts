import { describe, expect, it } from "vitest";

import { LIME_TIER, radiusOf } from "./fruits";
import type { World } from "./physics";
import { CRATE_WIDTH, STEP, addFruit, emptyWorld, landingY, stepWorld, wakeAll } from "./physics";

type CanMerge = (tier: number) => boolean;
const never: CanMerge = () => false,
  always: CanMerge = (tier) => tier < LIME_TIER;

/** seconds 초를 보내며 일어난 합치기의 수를 걸음마다 돌려준다 */
function run(world: World, seconds: number, canMerge = never): number[] {
  const merges: number[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const events = stepWorld(world, canMerge);
    merges.push(events.filter((e) => e.type === "merge").length);
  }
  return merges;
}

/** 가장 깊이 파고든 겹침(m) */
function deepest(world: World): number {
  let worst = 0;
  const { bodies } = world;
  bodies.forEach((a, i) => {
    worst = Math.max(worst, a.r - a.y, Math.abs(a.x) + a.r - CRATE_WIDTH / 2);
    for (const b of bodies.slice(i + 1))
      worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
  });
  return worst;
}

/** 크기가 섞인 과일 스무 알을 차례로 떨어뜨린다 */
function pileUp(): World {
  const world = emptyWorld();
  for (let i = 0; i < 20; i += 1) {
    addFruit(world, i % 5, Math.sin(i * 2.3) * 0.9, 3.2);
    run(world, 0.4);
  }
  return world;
}

/** 움직임의 기운(무게를 넓이로 친다) */
function energy(world: World): number {
  return world.bodies.reduce((sum, b) => {
    const mass = b.r * b.r;
    return sum + mass * (15 * b.y + (b.vx * b.vx + b.vy * b.vy) / 2 + (b.spin * b.r) ** 2 / 4);
  }, 0);
}

describe("stepWorld", () => {
  it("스무 알이 쌓인다 → 거의 겹치지 않는다", () => {
    const world = pileUp();
    run(world, 3);
    expect(deepest(world)).toBeLessThan(0.012);
  });

  it("쌓이고 나서 기다린다 → 모두 멈춰 잠들고 더 움직이지 않는다", () => {
    const world = pileUp();
    run(world, 8);
    expect(world.bodies.every((b) => b.isAsleep)).toBe(true);
    const spots = world.bodies.map((b) => [b.x, b.y]);
    run(world, 2);
    expect(world.bodies.map((b) => [b.x, b.y])).toEqual(spots);
  });

  it("건드리지 않는다 → 기운이 늘지 않는다", () => {
    const world = emptyWorld();
    for (let i = 0; i < 8; i += 1) addFruit(world, i % 4, (i - 4) * 0.25, 0.8 + i * 0.6);
    let last = energy(world);
    for (let k = 0; k < 40; k += 1) {
      run(world, 0.1);
      const now = energy(world);
      expect(now).toBeLessThanOrEqual(last * 1.004);
      last = now;
    }
  });

  it("아주 빠르게 떨어진다 → 바닥도 아래 과일도 뚫지 않는다", () => {
    const world = emptyWorld();
    addFruit(world, 0, 0, radiusOf(0));
    const fast = addFruit(world, 0, 0.01, 2.5);
    fast.vy = -400;
    for (let t = 0; t < 1; t += STEP) {
      stepWorld(world, never);
      expect(deepest(world)).toBeLessThan(0.05);
    }
  });

  it("옆으로 민다 → 미끄러지지 않고 굴러간다", () => {
    const world = emptyWorld();
    const ball = addFruit(world, 2, -0.8, radiusOf(2));
    ball.vx = 1.5;
    run(world, 0.4);
    // 오른쪽으로 가면 시계 방향(-)으로 돈다
    expect(ball.spin).toBeLessThan(0);
    expect(Math.abs(ball.vx + ball.spin * ball.r)).toBeLessThan(0.12);
  });

  it("같은 셋이 한꺼번에 닿는다 → 한 쌍만 합쳐지고 하나는 남는다", () => {
    const world = emptyWorld();
    const r = radiusOf(1);
    for (const i of [-1, 0, 1]) addFruit(world, 1, i * r * 2, r);
    run(world, 0.5, always);
    expect(world.bodies.map((b) => b.tier).sort()).toEqual([1, 2]);
  });

  it("합쳐진 것이 또 같은 것에 닿는다 → 한 박자 뒤에 이어 합쳐진다", () => {
    const world = emptyWorld();
    const r = radiusOf(0),
      big = radiusOf(1);
    addFruit(world, 0, -r, r);
    addFruit(world, 0, r, r);
    addFruit(world, 1, 0.75, big).vx = -1;
    const merges = run(world, 1.5, always);
    const steps = merges.flatMap((n, i) => (n > 0 ? [i] : []));
    expect(world.bodies.map((b) => b.tier)).toEqual([2]);
    expect(steps).toHaveLength(2);
    expect((steps[1] - steps[0]) * STEP).toBeGreaterThan(0.1);
  });

  it("같은 처음 → 늘 같은 끝", () => {
    const ends = [pileUp(), pileUp()].map((w) => w.bodies.map((b) => [b.x, b.y, b.angle]));
    expect(ends[0]).toEqual(ends[1]);
  });
});

describe("landingY", () => {
  it("아래에 과일이 있다 → 그 위에 닿는 높이", () => {
    const world = emptyWorld();
    addFruit(world, 3, 0, radiusOf(3));
    expect(landingY(world, 0, 0.2)).toBeCloseTo(radiusOf(3) * 2 + 0.2);
    expect(landingY(world, 1, 0.2)).toBeCloseTo(0.2);
  });

  it("오래 놀아 과일이 수백 번 바뀌어도 쌓인 것이 튀어 오르지 않는다", () => {
    const world = emptyWorld();
    for (let i = 0; i < 6; i += 1) addFruit(world, 3, -1 + i * 0.4, 0.4 + i * 0.5);
    run(world, 2);
    let fastest = 0;
    for (let i = 0; i < 450; i += 1) {
      addFruit(world, 0, 0, 3);
      wakeAll(world);
      stepWorld(world, never);
      for (const b of world.bodies.slice(0, 6)) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy));
      world.bodies.pop();
    }
    expect(fastest).toBeLessThan(1);
  });
});

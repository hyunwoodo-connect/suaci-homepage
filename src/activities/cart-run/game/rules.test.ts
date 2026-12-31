import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { BODY, CART, gateOf, placeOn } from "./course";
import type { Lane } from "./course";
import { CRASH_TIME, Run } from "./rules";
import { rackRects } from "./racks";
import { follow, TURNING, YAWS } from "./world";
import { play, blind, GOOD, NORMAL, POOR } from "./testing/hands";

const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

/** 가운데 값 */
function middle(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.floor(ordered.length / 2)];
}

/** 첫 통로부터 큰길을 따라 n 개 */
function shapeOf(run: Run, n: number): string {
  const lanes: string[] = [];
  let lane: Lane | null = run.course.first;
  for (let i = 0; i < n && lane; i += 1, lane = lane.turn ?? lane.straight)
    lanes.push(`${lane.length.toFixed(2)}${lane.isWet}${lane.blocker?.kind}${lane.straight?.id}`);
  return lanes.join(" ");
}

describe("Run", () => {
  it("손 셋 → 잘하는 손 35~50초, 보통 손 55~85초, 서툰 손 130초 안이고 가장 빠른 손도 30초를 넘는다", () => {
    const good = SEEDS.map((seed) => play(seed, GOOD)),
      normal = SEEDS.map((seed) => play(seed, NORMAL)),
      poor = SEEDS.map((seed) => play(seed, POOR));
    const seconds = (runs: typeof good) => runs.map((one) => one.seconds);
    expect(Math.min(...seconds(good))).toBeGreaterThan(30);
    expect(middle(seconds(good))).toBeGreaterThan(35);
    expect(middle(seconds(good))).toBeLessThan(50);
    expect(middle(seconds(normal))).toBeGreaterThan(55);
    expect(middle(seconds(normal))).toBeLessThan(85);
    expect(Math.max(...seconds(poor))).toBeLessThan(130);
    expect(middle(normal.map((one) => one.crashes))).toBeGreaterThanOrEqual(3);
  });

  it("한 번도 안 박은 판끼리 → 시간이 4초 안에 모인다(배치 운이 기록을 가르지 않는다)", () => {
    for (const greed of [0, 1]) {
      const steady = { ...GOOD, shake: 0.012, lapse: 0, greed },
        clean = SEEDS.slice(0, 60)
          .map((seed) => play(seed, steady))
          .filter((one) => one.crashes === 0)
          .map((one) => one.seconds);
      expect(clean.length).toBeGreaterThan(45);
      expect(Math.max(...clean) - Math.min(...clean)).toBeLessThan(4);
    }
  });

  it("보지 않는 손(놓기·마구·일정한 박자) → 5분을 해도 못 깬다", () => {
    const winners: string[] = [];
    for (const seed of SEEDS) {
      const rand = seeded(seed + 77),
        hands: [string, () => number][] = [
          ["놓기", () => Infinity],
          ["마구", () => 0.05 + rand() * 0.5],
          ["느긋하게 마구", () => 0.4 + rand() * 1.2],
        ];
      for (const every of [0.1, 0.2, 0.35, 0.5, 0.7, 0.8, 0.9, 1, 1.05, 1.1, 1.2, 1.3, 1.5])
        hands.push([`${every}초마다`, () => every]);
      for (const [name, next] of hands) {
        const seconds = blind(seed, next);
        if (seconds < Infinity) winners.push(`${name} ${seed}: ${seconds.toFixed(0)}`);
      }
    }
    expect(winners).toEqual([]);
  }, 30_000);

  it("씨앗이 다르면 → 통로가 다르다", () => {
    const shapes = SEEDS.map((seed) => shapeOf(new Run(seeded(seed)), 7));
    expect(new Set(shapes).size).toBe(SEEDS.length);
  });

  it("첫 손짓 → 언제 눌러도 꺾인다", () => {
    const run = new Run(seeded(3));
    run.advance(5);
    const events = run.tap();
    expect(events.at(-1)).toMatchObject({ type: "turn", verdict: "good" });
    expect(run.lane).toBe(run.course.first.turn);
  });

  it("누르지 않으면 → 끝 진열대에 박고, 간식을 흘린 뒤 다음 통로에서 다시 달린다", () => {
    const run = new Run(seeded(5));
    run.count = 5;
    run.tap();
    while (run.lane.isLesson) {
      run.advance(1 / 60);
      if (run.isWaiting) run.tap();
    }
    const lane = run.lane;
    let before = 0;
    while (run.crashes === 0) {
      before = run.count;
      run.advance(1 / 120);
    }
    expect(run.count).toBeLessThan(before);
    run.advance(CRASH_TIME + 0.1);
    expect(run.crashed).toBe(-1);
    expect(run.lane).not.toBe(lane);
  });

  it("미끄러진 뒤의 자리 → 누를 때 겨눈 자리와 같고 통로 안이다", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const run = new Run(seeded(seed));
      run.tap();
      while (run.lane.isLesson) {
        run.advance(1 / 60);
        if (run.isWaiting) run.tap();
      }
      const gate = gateOf(run.lane),
        wanted = gate ? (gate.from + gate.to) / 2 : 0;
      while (run.aim < wanted) run.advance(1 / 240);
      const { aim } = run;
      run.tap();
      const { lane } = run;
      run.advance(0.8);
      if (run.lane !== lane) continue;
      const { off } = placeOn(lane, run.at);
      expect(off).toBeCloseTo(aim, 1);
      expect(Math.abs(off)).toBeLessThanOrEqual(lane.half - CART + 0.01);
    }
  });

  it("박지 않고 달리는 동안 → 카트의 네모가 진열대를 뚫지 않는다", () => {
    let deepest = 0;
    for (const seed of SEEDS) {
      let yaw: number = YAWS[0];
      play(seed, { ...NORMAL, shake: 0.05, lapse: 0 }, 60, (run, dt) => {
        yaw += (YAWS[run.heading] - yaw) * follow(TURNING.ride, dt);
        // 통로를 가로질러 곧 박을 카트는 재지 않는다
        if (run.crashed >= 0 || run.heading !== run.lane.dir) return;
        const near = run.course.lanes.filter((lane) => Math.abs(lane.id - run.lane.id) < 4),
          rects = rackRects(near);
        for (const along of [-BODY.rear, 0, 0.4, BODY.front])
          for (const side of [-BODY.side, BODY.side]) {
            const u = run.at[0] + Math.sin(yaw) * along + Math.cos(yaw) * side,
              v = run.at[1] - Math.cos(yaw) * along + Math.sin(yaw) * side;
            for (const [left, right, low, high] of rects) {
              const depth = Math.min(u - left, right - u, v - low, high - v);
              deepest = Math.max(deepest, depth);
            }
          }
      });
    }
    expect(deepest).toBeLessThan(0.05);
  }, 30_000);
});

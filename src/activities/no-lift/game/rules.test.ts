import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { FLOORS } from "../goal";
import { BODY, Climb, floorOf, FLOOR, HALF, HANG, HOME_Y, HOP } from "./rules";
import type { Hand } from "./testing";
import { aimer, leaveAt, play } from "./testing";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);

/** 여러 판의 걸린 시간을 빠른 순으로 */
function times(make: () => Hand, limit = 400): number[] {
  const all = SEEDS.map((seed) => {
    const rng = seeded(seed),
      climb = new Climb(rng),
      hand = make();
    return play(climb, hand, rng, limit);
  });
  return all.sort((a, b) => a - b);
}

/** 가운데 값 */
function median(all: number[]): number {
  return all[Math.floor(all.length / 2)];
}

describe("엘리베이터 고장 규칙", () => {
  it("층: 높이를 층으로 읽고 0..목표를 벗어나지 않는다", () => {
    expect(floorOf(-1)).toBe(0);
    expect(floorOf(FLOOR * 7)).toBe(7);
    expect(floorOf(HOME_Y + 9)).toBe(FLOORS);
  });

  it("디딜 것 사이 → 뛰어 닿고, 위의 것 밑에 선 몸이 들어간다", () => {
    for (const seed of SEEDS) {
      const { steps } = new Climb(seeded(seed));
      for (let i = 1; i < steps.length; i += 1) {
        const gap = steps[i].y - steps[i - 1].y;
        expect(gap).toBeLessThan(HOP.plain);
        expect(gap - HANG).toBeGreaterThan(BODY);
        expect(gap * 2).toBeLessThan(HOP.perfect);
      }
    }
  });

  it("맨 위는 우리 집이다", () => {
    const { steps } = new Climb(seeded(3)),
      last = steps[steps.length - 1];
    expect(last.kind).toBe("home");
    expect(last.y).toBe(HOME_Y);
  });

  it("서툰 손도 반은 110초 안에 다 오른다", () => {
    const all = times(() => aimer(0.5, 0.35));
    expect(median(all)).toBeLessThan(110);
    expect(all[all.length - 1]).toBeLessThan(220);
  });

  it("잘 겨눌수록 빠르다 — 가운데를 밟으면 더 높이 뛴다", () => {
    const sharp = times(() => aimer(0.08, 0.05)),
      plain = times(() => aimer(0.32, 0.25)),
      clumsy = times(() => aimer(0.5, 0.35));
    expect(median(sharp)).toBeLessThan(median(plain) * 0.85);
    expect(median(plain)).toBeLessThan(median(clumsy));
  });

  it("가만히 두기·한쪽으로 밀기 → 못 깬다", () => {
    const cheats: Hand[] = [() => 0, () => HALF, () => -HALF];
    for (const cheat of cheats) {
      const best = times(() => cheat, 150)[0];
      expect(best).toBeGreaterThanOrEqual(149);
    }
  });

  it("높은 데까지 오른 뒤 손을 떼거나 마구 흔들기 → 2분을 둬도 못 깬다", () => {
    const flip: Hand = (climb) => {
        const beat = Math.floor(climb.time * 2);
        return beat % 2 === 0 ? HALF : -HALF;
      },
      shake: Hand = (climb) => Math.sin(climb.time * 6) * HALF;
    for (const cheat of [null, flip, shake])
      for (const floor of [38, 50, 55])
        for (const seed of SEEDS) {
          const climb = new Climb(seeded(seed)),
            rng = seeded(seed + 99);
          leaveAt(climb, floor, cheat, rng, 120);
          expect(climb.isHome).toBe(false);
        }
  });

  it("다음 칸 밑에 손을 대고 가만히 기다리기 → 오른다", () => {
    for (const seed of SEEDS) {
      const climb = new Climb(seeded(seed)),
        next = climb.steps[1];
      for (let i = 0; i < 600 && climb.y < next.y; i += 1) climb.advance(1 / 60, next.x);
      expect(climb.y).toBeGreaterThanOrEqual(next.y);
    }
  });

  it("같은 것을 다시 밟으면 가운데라도 PERFECT 가 아니다", () => {
    const climb = new Climb(seeded(5)),
      seen: boolean[] = [];
    for (let i = 0; i < 600; i += 1)
      for (const event of climb.advance(1 / 60, 0))
        if (event.type === "bounce" && event.step === 0) seen.push(event.isPerfect);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.slice(1)).not.toContain(true);
  });
});

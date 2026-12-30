import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { makeLayout, PAR_MARKS } from "./layout";
import type { Dir } from "./room";
import { DIRS } from "./room";
import { WAVES } from "./rules";
import { newRun } from "./run";
import { blind, clumsy, judged, play, skilled, sloppy } from "./testing/player";

// 꼼수가 안 통하고, 실력이 기록에 실린다는 것을 손 여럿으로 돌려서 지킨다

const SEEDS = [11, 222, 3333, 44444, 555555, 6, 77, 888];
const MINUTE = 60_000;
// 배치를 까는 데 시간이 든다 — 씨앗마다 한 번만 깔고 판만 새로 연다(판은 배치를 고치지 않는다)
const layouts = new Map(SEEDS.map((seed) => [seed, makeLayout(seed)]));
const run = (seed: number) => newRun(layouts.get(seed) ?? makeLayout(seed));
/** 오래 도는 테스트의 한도(ms) — 다른 일로 바쁜 기계에서도 넉넉하게 */
const SLOW = 60_000;
/** 늦는 손이 깨야 하는 시간(ms): 1분 50초 */
const LATE_LIMIT_MS = 110_000;
const average = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;

describe("꼼수", () => {
  it("가만히 두면 하나도 못 먹는다", () => {
    const idle = play(run(11), () => null, 5 * MINUTE);
    expect(idle.isCleared).toBe(false);
  });

  it("한 번 밀고 가만히 두면 벽 앞에서 선다", () => {
    for (const dir of DIRS) {
      const game = run(11);
      const once = blind(Infinity, () => dir);
      expect(play(game, once, 5 * MINUTE).isCleared).toBe(false);
      expect(game.eaten).toBeLessThanOrEqual(3);
    }
  });

  it("한쪽으로만 계속 밀면 벽에 박기만 한다", () => {
    for (const dir of DIRS) {
      const game = run(222);
      const same = blind(150, () => dir);
      expect(play(game, same, 5 * MINUTE).isCleared).toBe(false);
      expect(game.eaten).toBeLessThanOrEqual(3);
      expect(game.bonks).toBeGreaterThan(100);
    }
  });

  it("좌우·위아래로 번갈아 비비면 제자리다", { timeout: SLOW }, () => {
    const pairs: [Dir, Dir][] = [
      ["left", "right"],
      ["up", "down"],
    ];
    for (const [a, b] of pairs) {
      for (const everyMs of [60, 120, 250, 500]) {
        const game = run(3333);
        const rub = blind(everyMs, (count) => (count % 2 ? a : b));
        expect(play(game, rub, 5 * MINUTE).isCleared).toBe(false);
        expect(game.eaten).toBeLessThanOrEqual(6);
      }
    }
  });

  it("네 쪽을 차례로 돌려 밀어도(빙글빙글) 못 깬다", { timeout: SLOW }, () => {
    for (const everyMs of [80, 200, 400, 700, 1100]) {
      const game = run(44444);
      const spin = blind(everyMs, (count) => DIRS[count % 4]);
      expect(play(game, spin, 5 * MINUTE).isCleared).toBe(false);
    }
  });

  it("보지 않고 마구 밀면 5분이 지나도 못 깬다", { timeout: SLOW }, () => {
    for (const seed of SEEDS) {
      for (const everyMs of [70, 160, 350, 800]) {
        const random = seeded(seed + everyMs);
        const mash = blind(everyMs, () => DIRS[Math.floor(random() * 4)]);
        expect(play(run(seed), mash, 5 * MINUTE).isCleared).toBe(false);
      }
    }
  });
});

describe("실력", () => {
  const good = SEEDS.map((seed) => play(run(seed), skilled(), 5 * MINUTE));
  const poor = SEEDS.map((seed) => play(run(seed), clumsy(300, seeded(seed)), 5 * MINUTE));
  // 판마다 손의 운을 셋씩 바꿔 본다 — 한 번 운 좋게 든 것으로는 통과하지 않는다
  const late = SEEDS.flatMap((seed) =>
    [1, 2, 3].map((luck) => {
      const random = seeded(seed * 13 + luck),
        hand = judged(random);
      return play(run(seed), hand, 5 * MINUTE);
    }),
  );

  it("잘하는 손은 1분 안에 깬다 — 그래도 가장 빠른 길보다 빠를 수는 없다", () => {
    for (const played of good) {
      expect(played.isCleared).toBe(true);
      expect(played.ms).toBeLessThan(MINUTE);
      expect(played.ms).toBeGreaterThanOrEqual(PAR_MARKS[WAVES - 1] - 500);
    }
  });

  it("서툰 손도 2분 안에 깬다", () => {
    for (const played of poor) {
      expect(played.isCleared).toBe(true);
      expect(played.ms).toBeLessThan(2 * MINUTE);
    }
  });

  it("늦고 가끔 잘못 미는 손(판정용)도 어느 판에서든 1분 50초 안에 깬다", () => {
    for (const played of late) {
      expect(played.isCleared).toBe(true);
      expect(played.ms).toBeLessThan(LATE_LIMIT_MS);
    }
  });

  it("훨씬 늦고 넷에 한 번 잘못 미는 손도 1분 50초 안에 깬다 — 박은 묶음 뒤에는 먼지가 가까이 한 줄로 깔린다", () => {
    for (const seed of SEEDS) {
      for (const luck of [1, 2]) {
        const random = seeded(seed * 13 + luck),
          hand = sloppy(600, 0.25, random),
          played = play(run(seed), hand, 5 * MINUTE);
        expect(played.isCleared).toBe(true);
        expect(played.ms).toBeLessThan(LATE_LIMIT_MS);
      }
    }
  });

  it("늦는 손은 잘하는 손보다 뚜렷이(1.3배 넘게) 느리다 — 조금 서툰 손도 잘하는 손을 앞서지는 못한다", () => {
    const goodMs = average(good.map((played) => played.ms)),
      poorMs = average(poor.map((played) => played.ms)),
      lateMs = average(late.map((played) => played.ms));
    expect(lateMs).toBeGreaterThan(goodMs * 1.3);
    expect(poorMs).toBeGreaterThan(goodMs * 1.1);
  });

  it("판마다 쉬운 정도가 비슷하다: 잘하는 손의 기록이 판에 따라 20% 넘게 벌어지지 않는다", () => {
    const times = good.map((played) => played.ms);
    const spread = Math.max(...times) - Math.min(...times);
    expect(spread).toBeLessThan(average(times) * 0.2);
  });
});

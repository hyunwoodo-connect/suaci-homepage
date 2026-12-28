import { describe, expect, it } from "vitest";

import { STAR_LINE_GOAL } from "../goal";
import { seeded } from "./rng";
import type { Round } from "./round";
import {
  GOAL,
  HINT_AFTER,
  NEXT_MS,
  SLIP_MS,
  drag,
  goOn,
  isCleared,
  isHinting,
  lift,
  press,
  startRound,
} from "./round";
import type { Point } from "./sky";
import { REACH, STAGES } from "./sky";
import { readRoute } from "./testing/players";

const FINGER = 1;

/** 지금 별자리를 맞는 길로 끝까지 긋는다(now 에 누르고 바로 긋는다) */
function solve(round: Round, now: number) {
  const { stars } = round.sky;
  const route = readRoute(round.sky);
  expect(press(round, FINGER, stars[route[0]], now)).toBe("start");
  for (let step = 1; step < route.length; step += 1)
    drag(round, FINGER, stars[route[step - 1]], stars[route[step]], now);
}

/** stage 번째(0부터) 별자리가 떠서 누를 수 있는 판과 그 시각 */
function roundAt(stage: number, seed = 3): { round: Round; now: number } {
  const round = startRound(seeded(seed), 0);
  let now = 0;
  while (round.done < stage) {
    solve(round, now);
    now += NEXT_MS;
  }
  return { round, now };
}

/** 선이 없는 두 별(a 에서 b 로 건너뛸 수 없다) */
function unlinked(round: Round): [number, number] {
  const { stars, lines } = round.sky;
  for (let a = 0; a < stars.length; a += 1)
    for (let b = 0; b < stars.length; b += 1) {
      const isLinked = lines.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
      if (a !== b && !isLinked) return [a, b];
    }
  throw new Error("모든 별이 이어져 있다");
}

describe("긋기", () => {
  it("목표의 수는 틀의 수와 같다(시작 화면의 말이 맞다)", () => {
    expect(GOAL).toBe(STAGES.length);
    expect(STAR_LINE_GOAL.count).toBe(GOAL);
  });

  it("첫 별자리(세모): 어느 별에서 어느 쪽으로 그어도 그려진다 → 첫 손짓은 실패하지 않는다", () => {
    for (const first of [0, 1, 2])
      for (const turn of [1, 2]) {
        const round = startRound(seeded(first * 2 + turn), 0);
        const { stars } = round.sky;
        const order = [first, (first + turn) % 3, (first + turn * 2) % 3, first];
        expect(press(round, FINGER, stars[order[0]], 0)).toBe("start");
        for (let step = 1; step < order.length; step += 1)
          expect(
            drag(round, FINGER, stars[order[step - 1]], stars[order[step]], 0).slip,
          ).toBeNull();
        expect(round.done).toBe(1);
      }
  });

  it("별이 아닌 곳을 누르면 아무 일도 없다", () => {
    const round = startRound(seeded(1), 0);
    expect(press(round, FINGER, { x: 9, y: 9 }, 0)).toBe("miss");
    expect(round.finger).toBeNull();
  });

  it("선을 다 그으면 다음 별자리가 뜨고, 손을 뗐다 다시 눌러야 한다(누른 채 다음 것이 그어지지 않는다)", () => {
    const round = startRound(seeded(1), 0);
    const before = round.sky;
    solve(round, 0);
    expect(round.done).toBe(1);
    expect(round.sky).not.toBe(before);
    expect(round.finger).toBeNull();
    const spot = round.sky.stars[round.sky.starts[0]];
    expect(drag(round, FINGER, spot, spot, 10).lines).toEqual([]);
    expect(press(round, FINGER, spot, NEXT_MS - 1)).toBe("locked");
    expect(press(round, FINGER, spot, NEXT_MS)).toBe("start");
  });

  it("빨리 그어 한 번에 별 셋을 지나도 지난 순서대로 다 그어진다(건너뛰지 않는다)", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    // 세 별을 잇는 꺾인 길을 두 번의 움직임으로: 가운데 별을 스치듯 지난다
    const first = drag(round, FINGER, stars[route[0]], stars[route[1]], now),
      second = drag(round, FINGER, stars[route[1]], stars[route[2]], now);
    expect([...first.lines, ...second.lines]).toHaveLength(2);
    expect(round.trail).toEqual(route.slice(0, 3));
  });

  it("여덟을 다 그리면 깬다. 그 뒤에는 눌러도 그어지지 않는다", () => {
    const { round, now } = roundAt(GOAL);
    expect(isCleared(round)).toBe(true);
    expect(press(round, FINGER, round.sky.stars[0], now + 5000)).toBe("locked");
  });

  it("깬 뒤 계속 놀면 마지막 틀의 별자리가 이어서 나온다", () => {
    const { round, now } = roundAt(GOAL);
    goOn(round, now);
    expect(isCleared(round)).toBe(false);
    expect(round.stage).toBe(GOAL - 1);
    solve(round, now + NEXT_MS);
    expect(round.done).toBe(GOAL + 1);
    expect(isCleared(round)).toBe(false);
  });
});

describe("틀리면 그 별자리를 처음부터", () => {
  it("다 긋기 전에 손을 떼면 그은 선이 지워지고 잠깐 못 누른다", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    drag(round, FINGER, stars[route[0]], stars[route[1]], now);
    expect(lift(round, FINGER, now)).toBe("dropped");
    expect(round.taken.some(Boolean)).toBe(false);
    expect(round.done).toBe(1);
    expect(press(round, FINGER, stars[route[0]], now + SLIP_MS - 1)).toBe("locked");
    expect(press(round, FINGER, stars[route[0]], now + SLIP_MS)).toBe("start");
  });

  it("별만 눌렀다 떼면(선을 안 그었으면) 벌이 없다", () => {
    const { round, now } = roundAt(1);
    const spot = round.sky.stars[round.sky.starts[0]];
    press(round, FINGER, spot, now);
    expect(lift(round, FINGER, now)).toBeNull();
    expect(press(round, FINGER, spot, now)).toBe("start");
  });

  it("그은 선을 되밟는 것은 봐준다 — 선이 두 번 그어지지도, 틀리지도 않는다", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    drag(round, FINGER, stars[route[0]], stars[route[1]], now);
    const back = drag(round, FINGER, stars[route[1]], stars[route[0]], now);
    expect(back).toMatchObject({ lines: [], slip: null });
    expect(round.trail).toEqual(route.slice(0, 2));
    expect(round.taken.filter(Boolean)).toHaveLength(1);
  });

  it("알려 준 별이 아닌 데서는 시작할 수 없다(벌은 없다)", () => {
    const { round, now } = roundAt(1);
    const wrong = round.sky.stars.findIndex((_, star) => !round.sky.starts.includes(star));
    expect(isHinting(round)).toBe(true);
    expect(press(round, FINGER, round.sky.stars[wrong], now)).toBe("refused");
    expect(round.fails).toBe(0);
    expect(round.lockedUntil).toBeLessThanOrEqual(now);
  });

  it("5번째부터: 홀수 별이 아닌 데서 시작하면 끝까지 못 가고 갇힌다(stuck)", () => {
    const { round, now } = roundAt(4);
    expect(isHinting(round)).toBe(false);
    const { stars, lines, starts } = round.sky;
    const wrong = stars.findIndex((_, star) => !starts.includes(star));
    expect(press(round, FINGER, stars[wrong], now)).toBe("start");
    let at = wrong,
      slip: string | null = null;
    while (slip === null) {
      const index = lines.findIndex(([a, b], k) => !round.taken[k] && (a === at || b === at));
      const [a, b] = lines[index],
        next = a === at ? b : a;
      slip = drag(round, FINGER, stars[at], stars[next], now).slip;
      at = next;
    }
    expect(slip).toBe("stuck");
    expect(round.done).toBe(4);
    expect(round.fails).toBe(1);
    expect(round.finger).toBeNull();
  });

  it(`${HINT_AFTER}번 틀리면 시작할 별을 알려 준다(서툰 손이 헤매지 않게)`, () => {
    const { round, now } = roundAt(4);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    let at = now;
    for (let fail = 0; fail < HINT_AFTER; fail += 1) {
      expect(isHinting(round)).toBe(false);
      press(round, FINGER, stars[route[0]], at);
      drag(round, FINGER, stars[route[0]], stars[route[1]], at);
      lift(round, FINGER, at);
      at += SLIP_MS;
    }
    expect(isHinting(round)).toBe(true);
  });
});

describe("꼼수", () => {
  it("선이 없는 별로 건너뛰면 그어지지 않고 처음부터다(astray)", () => {
    const { round, now } = roundAt(4);
    const [a, b] = unlinked(round);
    const { stars } = round.sky;
    expect(press(round, FINGER, stars[a], now)).toBe("start");
    // 사이의 다른 별을 피해 크게 돌아서 b 의 한가운데로 들어간다
    const outside: Point = { x: stars[b].x + 50, y: stars[b].y + 50 };
    round.trail = [a];
    const stroke = drag(round, FINGER, outside, stars[b], now);
    expect(stroke).toMatchObject({ lines: [], slip: "astray", slipStar: b });
    expect(round.taken.some(Boolean)).toBe(false);
    expect(press(round, FINGER, stars[a], now + SLIP_MS - 1)).toBe("locked");
  });

  it("선이 없는 별의 가장자리를 스친 것은 봐준다(한가운데를 밟아야 틀린 것이다)", () => {
    const { round, now } = roundAt(4);
    const [a, b] = unlinked(round);
    const { stars } = round.sky;
    press(round, FINGER, stars[a], now);
    const edge: Point = { x: stars[b].x + REACH * 0.9, y: stars[b].y },
      away: Point = { x: stars[b].x + 50, y: stars[b].y };
    expect(drag(round, FINGER, away, edge, now).slip).toBeNull();
  });

  it("두 손가락: 둘째 손가락은 누르지도, 긋지도, 떼어서 지우지도 못한다", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    expect(press(round, 2, stars[route[1]], now)).toBe("busy");
    expect(drag(round, 2, stars[route[0]], stars[route[1]], now).lines).toEqual([]);
    expect(lift(round, 2, now)).toBeNull();
    expect(round.finger).toBe(FINGER);
    expect(round.trail).toEqual([route[0]]);
  });

  it("한 손가락이 긋는 동안 다른 손가락으로 멀리 있는 별을 찍어 건너뛸 수 없다", () => {
    const { round, now } = roundAt(4);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    for (const star of route.slice(1)) {
      press(round, 2, stars[star], now);
      drag(round, 2, stars[star], stars[star], now);
    }
    expect(round.taken.some(Boolean)).toBe(false);
  });

  it("틀린 뒤 누른 채 버티거나 바로 다시 눌러도 SLIP_MS 동안은 안 그어진다", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    drag(round, FINGER, stars[route[0]], stars[route[1]], now);
    lift(round, FINGER, now);
    for (let at = now; at < now + SLIP_MS; at += 50) {
      expect(press(round, FINGER, stars[route[0]], at)).toBe("locked");
      expect(drag(round, FINGER, stars[route[0]], stars[route[1]], at).lines).toEqual([]);
    }
  });
});

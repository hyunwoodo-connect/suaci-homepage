import { describe, expect, it } from "vitest";

import { STAR_LINE_GOAL } from "../goal";
import { seeded } from "./rng";
import type { Round } from "./round";
import {
  GOAL,
  HELP_MS,
  NEXT_MS,
  SLIP_MS,
  drag,
  freeLines,
  goOn,
  guideLine,
  isCleared,
  isGuiding,
  isHinting,
  lift,
  prepare,
  press,
  ringStars,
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

/** 틀리면 처음부터인 첫 별자리(배우는 둘 다음)와, 시작 별을 안 알려 주는 첫 별자리의 자리 */
const STRICT = STAGES.findIndex((spec) => !spec.isForgiving),
  UNHINTED = STAGES.findIndex((spec) => !spec.isHinted);

/** 일방통행 선 하나와 그 두 별: from 에서 to 로만 간다 */
function oneWayLine(round: Round): { from: number; to: number } {
  const index = round.sky.oneWay.findIndex(Boolean),
    [from, to] = round.sky.lines[index];
  return { from, to };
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

  it("다음 별자리를 미리 지어 두면 넘어갈 때 그 별자리가 뜬다(마지막 별자리 뒤에는 지을 것이 없다)", () => {
    const { round, now } = roundAt(2);
    prepare(round);
    const made = round.upcoming;
    expect(made).not.toBeNull();
    solve(round, now);
    expect(round.sky).toBe(made);
    expect(round.upcoming).toBeNull();
    const last = roundAt(GOAL - 1).round;
    prepare(last);
    expect(last.upcoming).toBeNull();
  });
});

describe("배우는 별자리(처음 둘)는 벌이 없다", () => {
  it("긋다 손을 떼도 그은 선이 남고, 못 누르는 틈도 없다 → 뗀 별에서 이어 그어 끝낸다", () => {
    const { round, now } = roundAt(1);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    drag(round, FINGER, stars[route[0]], stars[route[1]], now);
    expect(lift(round, FINGER, now)).toBeNull();
    expect(round.taken.filter(Boolean)).toHaveLength(1);
    expect(ringStars(round, now)).toEqual([route[1]]);
    expect(press(round, FINGER, stars[route[0]], now)).toBe("refused");
    expect(press(round, FINGER, stars[route[1]], now)).toBe("start");
    for (let step = 2; step < route.length; step += 1)
      drag(round, FINGER, stars[route[step - 1]], stars[route[step]], now);
    expect(round.done).toBe(2);
  });

  it("선이 없는 별을 밟아도 아무 일이 없다", () => {
    const { round, now } = roundAt(1);
    const [a, b] = unlinked(round);
    const { stars } = round.sky;
    // 뗀 자리에서 이어 긋는 것처럼 a 에 서 있게 한다(a 가 시작 별이 아닐 수 있다)
    round.trail = [a];
    expect(press(round, FINGER, stars[a], now)).toBe("start");
    const outside: Point = { x: stars[b].x + 50, y: stars[b].y + 50 };
    expect(drag(round, FINGER, outside, stars[b], now)).toMatchObject({ lines: [], slip: null });
    expect(round.finger).toBe(FINGER);
  });

  it("배우는 별자리는 처음 둘뿐이고, 둘 다 시작할 별을 알려 준다", () => {
    expect(STRICT).toBe(2);
    for (const spec of STAGES.slice(0, STRICT)) expect(spec).toMatchObject({ isHinted: true });
  });
});

describe("틀리면 그 별자리를 처음부터(3번째부터)", () => {
  it("다 긋기 전에 손을 떼면 그은 선이 지워지고 SLIP_MS 동안 못 누른다", () => {
    const { round, now } = roundAt(STRICT);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    press(round, FINGER, stars[route[0]], now);
    drag(round, FINGER, stars[route[0]], stars[route[1]], now);
    expect(lift(round, FINGER, now)).toBe("dropped");
    expect(round.taken.some(Boolean)).toBe(false);
    expect(round.done).toBe(STRICT);
    expect(press(round, FINGER, stars[route[0]], now + SLIP_MS - 1)).toBe("locked");
    expect(press(round, FINGER, stars[route[0]], now + SLIP_MS)).toBe("start");
  });

  it("틀린 값은 1초가 넘는다(길을 안 읽고 긋는 손이 치르는 값)", () => {
    expect(SLIP_MS).toBeGreaterThanOrEqual(1200);
  });

  it("별만 눌렀다 떼면(선을 안 그었으면) 벌이 없다", () => {
    const { round, now } = roundAt(STRICT);
    const spot = round.sky.stars[round.sky.starts[0]];
    press(round, FINGER, spot, now);
    expect(lift(round, FINGER, now)).toBeNull();
    expect(press(round, FINGER, spot, now)).toBe("start");
  });

  it("그은 선을 되밟는 것은 봐준다 — 선이 두 번 그어지지도, 틀리지도 않는다", () => {
    const { round, now } = roundAt(STRICT);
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
    const { round, now } = roundAt(STRICT);
    const wrong = round.sky.stars.findIndex((_, star) => !round.sky.starts.includes(star));
    expect(isHinting(round, now)).toBe(true);
    expect(press(round, FINGER, round.sky.stars[wrong], now)).toBe("refused");
    expect(round.lockedUntil).toBeLessThanOrEqual(now);
  });

  it("시작 별을 안 알려 주는 별자리: 틀린 별에서 시작하면 끝까지 못 가고 갇힌다(stuck)", () => {
    const { round, now } = roundAt(UNHINTED);
    expect(isHinting(round, now)).toBe(false);
    const { stars, lines, starts } = round.sky;
    const wrong = stars.findIndex(
      (_, star) => !starts.includes(star) && freeLines(round, star).length > 0,
    );
    expect(press(round, FINGER, stars[wrong], now)).toBe("start");
    let at = wrong,
      slip: string | null = null;
    while (slip === null) {
      const [a, b] = lines[freeLines(round, at)[0]],
        next = a === at ? b : a;
      slip = drag(round, FINGER, stars[at], stars[next], now).slip;
      at = next;
    }
    expect(slip).toBe("stuck");
    expect(round.done).toBe(UNHINTED);
    expect(round.finger).toBeNull();
  });
});

describe("일방통행", () => {
  it("화살표대로 가면 그어진다", () => {
    const { round, now } = roundAt(UNHINTED);
    const { from, to } = oneWayLine(round);
    const { stars } = round.sky;
    press(round, FINGER, stars[from], now);
    expect(drag(round, FINGER, stars[from], stars[to], now).lines).toHaveLength(1);
  });

  it("화살표를 거슬러 가면 그어지지 않고 처음부터다(against)", () => {
    const { round, now } = roundAt(UNHINTED);
    const { from, to } = oneWayLine(round);
    const { stars } = round.sky;
    expect(press(round, FINGER, stars[to], now)).toBe("start");
    const stroke = drag(round, FINGER, stars[to], stars[from], now);
    expect(stroke).toMatchObject({ lines: [], slip: "against", slipStar: from });
    expect(press(round, FINGER, stars[to], now + SLIP_MS - 1)).toBe("locked");
  });

  it("거슬러 갈 별의 가장자리를 스친 것은 봐준다", () => {
    const { round, now } = roundAt(UNHINTED);
    const { from, to } = oneWayLine(round);
    const { stars } = round.sky;
    press(round, FINGER, stars[to], now);
    const dx = stars[to].x - stars[from].x,
      dy = stars[to].y - stars[from].y,
      length = Math.hypot(dx, dy),
      edge: Point = {
        x: stars[from].x + (dx / length) * REACH * 0.9,
        y: stars[from].y + (dy / length) * REACH * 0.9,
      };
    expect(drag(round, FINGER, stars[to], edge, now).slip).toBeNull();
  });

  it("이미 그은 일방통행 선을 되밟는 것은 봐준다", () => {
    const { round, now } = roundAt(UNHINTED);
    const { from, to } = oneWayLine(round);
    const { stars } = round.sky;
    press(round, FINGER, stars[from], now);
    drag(round, FINGER, stars[from], stars[to], now);
    if (round.finger === null) return;
    expect(drag(round, FINGER, stars[to], stars[from], now)).toMatchObject({
      lines: [],
      slip: null,
    });
  });
});

describe("오래 헤매면 길을 짚어 준다", () => {
  it("여러 번 틀려도 HELP_MS 전에는 안 알려 준다(빨리 틀려서 앞당길 수 없다)", () => {
    const { round, now } = roundAt(UNHINTED);
    const route = readRoute(round.sky);
    const { stars } = round.sky;
    let at = now;
    for (let fail = 0; fail < 6; fail += 1) {
      press(round, FINGER, stars[route[0]], at);
      drag(round, FINGER, stars[route[0]], stars[route[1]], at);
      expect(lift(round, FINGER, at)).toBe("dropped");
      at += SLIP_MS;
    }
    expect(at).toBeLessThan(round.openedAt + HELP_MS);
    expect(isHinting(round, at)).toBe(false);
    expect(ringStars(round, at)).toEqual([]);
  });

  it("HELP_MS 가 지나면 시작 별에 고리가 뜨고, 긋는 동안 다음 선을 짚어 준다 → 따라가면 다 그려진다", () => {
    const { round, now } = roundAt(UNHINTED);
    const late = round.openedAt + HELP_MS;
    expect(isGuiding(round, late - 1)).toBe(false);
    expect(isGuiding(round, late)).toBe(true);
    expect(ringStars(round, late)).toEqual(round.sky.starts);
    const { stars, lines } = round.sky;
    let at = round.sky.starts[0];
    expect(now).toBeLessThan(late);
    press(round, FINGER, stars[at], late);
    while (round.done === UNHINTED) {
      const line = guideLine(round, late);
      if (line === null) throw new Error("짚어 줄 선이 없다");
      const [a, b] = lines[line],
        next = a === at ? b : a;
      expect(drag(round, FINGER, stars[at], stars[next], late).slip).toBeNull();
      at = next;
    }
    expect(round.done).toBe(UNHINTED + 1);
  });

  it("도움은 값이 싸지 않다: 기다리는 시간이 읽는 손이 한 별자리에 쓰는 시간보다 길다", () => {
    expect(HELP_MS).toBeGreaterThanOrEqual(8000);
  });

  it("배우는 별자리에서는 짚어 줄 것이 없다", () => {
    const round = startRound(seeded(1), 0);
    expect(isGuiding(round, HELP_MS * 3)).toBe(false);
  });
});

describe("꼼수", () => {
  it("선이 없는 별로 건너뛰면 그어지지 않고 처음부터다(astray)", () => {
    const { round, now } = roundAt(STRICT);
    const [a, b] = unlinked(round);
    const { stars } = round.sky;
    // 사이의 다른 별을 피해 크게 돌아서 b 의 한가운데로 들어간다
    const outside: Point = { x: stars[b].x + 50, y: stars[b].y + 50 };
    round.finger = FINGER;
    round.trail = [a];
    const stroke = drag(round, FINGER, outside, stars[b], now);
    expect(stroke).toMatchObject({ lines: [], slip: "astray", slipStar: b });
    expect(round.taken.some(Boolean)).toBe(false);
    expect(press(round, FINGER, stars[a], now + SLIP_MS - 1)).toBe("locked");
  });

  it("선이 없는 별의 가장자리를 스친 것은 봐준다(한가운데를 밟아야 틀린 것이다)", () => {
    const { round, now } = roundAt(STRICT);
    const [a, b] = unlinked(round);
    const { stars } = round.sky;
    round.finger = FINGER;
    round.trail = [a];
    const edge: Point = { x: stars[b].x + REACH * 0.9, y: stars[b].y },
      away: Point = { x: stars[b].x + 50, y: stars[b].y };
    expect(drag(round, FINGER, away, edge, now).slip).toBeNull();
  });

  it("두 손가락: 둘째 손가락은 누르지도, 긋지도, 떼어서 지우지도 못한다", () => {
    const { round, now } = roundAt(STRICT);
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
    const { round, now } = roundAt(UNHINTED);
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
    const { round, now } = roundAt(STRICT);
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

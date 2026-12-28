import { describe, expect, it } from "vitest";

import { STAR_LINE_GOAL } from "../goal";

import type { Round } from "./round";
import {
  BRIGHT_STREAK,
  COMET_MS,
  GOAL,
  HELP_MS,
  NEXT_CLEAN_MS,
  NEXT_MS,
  STUN_MS,
  cometAt,
  drag,
  isBright,
  isStunned,
  lift,
  litStars,
  needsHelp,
  press,
  startRound,
  targetStar,
  tick,
  tipStar,
} from "./round";
import { planeAt, starAt } from "./sky";
import type { Point } from "./view";
import { PHONE_ARENA } from "./view";

/** 별자리의 순서에서 n 번째 별의 자리 */
function node(round: Round, index: number, now = 0): Point {
  return starAt(round.sky, round.sky.path[index], now);
}

/** 첫 별을 누르고 count 개의 선을 곧게 잇는다 */
function draw(round: Round, count: number, now = 0) {
  if (round.reached === 0) press(round, node(round, 0, now), now);
  const upTo = round.reached + count;
  const events = [];
  for (let i = round.reached; i < upTo; i += 1)
    events.push(...drag(round, node(round, i, now), now));
  return events;
}

/** 별자리 하나를 다 그리고(지나가던 비행기는 치워 두고) 다음 별자리가 뜰 때까지 보낸다. 지난 시간을 돌려준다 */
function finishSky(round: Round, now: number): number {
  round.sky.planes = [];
  press(round, node(round, 0, now), now);
  draw(round, round.sky.path.length - round.reached, now);
  const after = now + NEXT_MS + 1;
  tick(round, after);
  return after;
}

/** n 번째 굴곡까지 간 판 */
function roundAt(stage: number, seed = 4): { round: Round; now: number } {
  const round = startRound(GOAL, seed, PHONE_ARENA);
  let now = 0;
  for (let i = 0; i < stage; i += 1) now = finishSky(round, now);
  return { round, now };
}

describe("목표", () => {
  it("목록에 보이는 별자리 수와 판의 틀 수가 같다", () => {
    expect(STAR_LINE_GOAL.count).toBe(GOAL);
  });
});

describe("round: 잇기", () => {
  it("첫 별을 누른다 → 그 별이 켜지고 손끝이 걸린다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    const events = press(round, node(round, 0), 0);
    expect(events.map((event) => event.type)).toEqual(["link"]);
    expect(round.isHeld).toBe(true);
    expect(tipStar(round)).toBe(round.sky.path[0]);
    expect(targetStar(round)).toBe(round.sky.path[1]);
  });

  it("첫 별이 아닌 데를 누른다 → 아무 일도 없다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    const events = press(round, node(round, 1), 0);
    expect(events).toEqual([{ type: "refuse", why: "first" }]);
    expect(round.reached).toBe(0);
  });

  it("누른 채 다음 별까지 긋는다 → 선이 남는다(빠르게 그어 한 번에 건너가도)", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    press(round, node(round, 0), 0);
    const events = drag(round, node(round, 1), 10);
    expect(events.map((event) => event.type)).toEqual(["link"]);
    expect(litStars(round).filter(Boolean)).toHaveLength(2);
  });

  it("누르지 않고 지나간다 → 아무 일도 없다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    expect(drag(round, node(round, 1), 0)).toEqual([]);
    expect(round.reached).toBe(0);
  });

  it("마지막 별까지 잇는다 → 별자리의 이름이 불리고, 조금 뒤 다음 별자리가 뜬다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA),
      first = round.sky;
    const events = draw(round, first.path.length - 1);
    expect(events.at(-1)).toEqual({ type: "named", shape: first.shape, isClean: true });
    expect(round.done).toBe(1);
    expect(tick(round, NEXT_CLEAN_MS - 10)).toEqual([]);
    expect(tick(round, NEXT_CLEAN_MS + 10)).toEqual([{ type: "next" }]);
    expect(round.sky).not.toBe(first);
    expect(round.reached).toBe(0);
  });

  it("여덟을 다 그린다 → 깬다", () => {
    const { round, now } = roundAt(GOAL - 1);
    round.sky.planes = [];
    const events = draw(round, round.sky.path.length - 1, now);
    expect(events.at(-1)).toEqual({ type: "clear" });
    expect(round.phase).toBe("cleared");
  });

  it("목표 없이 논다 → 여덟을 넘겨도 계속 뜬다", () => {
    const round = startRound(null, 2, PHONE_ARENA, 0, GOAL);
    const now = finishSky(round, 0);
    expect(round.phase).toBe("draw");
    expect(round.done).toBe(GOAL + 1);
    expect(now).toBeGreaterThan(0);
  });
});

describe("round: 배우는 둘", () => {
  it("엉뚱한 별을 건드린다 → 벌 없이 알려만 준다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    press(round, node(round, 0), 0);
    const events = drag(round, node(round, 2), 10);
    expect(events.some((event) => event.type === "slip")).toBe(false);
    expect(round.isHeld).toBe(true);
  });

  it("긋다가 손을 뗀다 → 선은 그대로, 손끝 별을 다시 잡으면 이어진다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    draw(round, 1);
    expect(lift(round, 10)).toEqual([{ type: "drop", isUndone: false }]);
    expect(round.reached).toBe(2);
    expect(press(round, node(round, 0), 20)).toEqual([{ type: "refuse", why: "tip" }]);
    press(round, node(round, 1), 30);
    expect(round.isHeld).toBe(true);
  });
});

describe("round: 값을 치른다", () => {
  it("엉뚱한 별을 건드린다 → 손을 놓치고 마지막 한 줄이 풀린다", () => {
    const { round, now } = roundAt(2);
    draw(round, 1, now);
    const wrong = node(round, 3, now);
    const events = drag(round, wrong, now);
    expect(events).toEqual([{ type: "slip", why: "star", at: expect.anything(), isUndone: true }]);
    expect(round.isHeld).toBe(false);
    expect(round.reached).toBe(1);
  });

  it("손을 놓친 동안 → 다시 못 잡는다. 거듭 놓칠수록 길다", () => {
    const { round, now } = roundAt(2);
    draw(round, 1, now);
    drag(round, node(round, 3, now), now);
    expect(isStunned(round, now + STUN_MS[0] - 1)).toBe(true);
    expect(press(round, node(round, 0, now), now + 10)).toEqual([{ type: "refuse", why: "stun" }]);
    const again = now + STUN_MS[0] + 1;
    press(round, node(round, 0, again), again);
    drag(round, node(round, 2, again), again);
    expect(isStunned(round, again + STUN_MS[1] - 1)).toBe(true);
  });

  it("긋다가 손을 뗀다 → 한 줄이 풀린다(첫 별은 남는다)", () => {
    const { round, now } = roundAt(2);
    draw(round, 2, now);
    expect(lift(round, now)).toEqual([{ type: "drop", isUndone: true }]);
    expect(round.reached).toBe(2);
    press(round, node(round, 1, now), now);
    lift(round, now);
    lift(round, now);
    expect(round.reached).toBe(1);
  });

  it("비행기 불빛을 건드린다 → 손을 놓친다", () => {
    const { round, now } = roundAt(3);
    const [plane] = round.sky.planes;
    expect(plane).toBeDefined();
    press(round, node(round, 0, now), now);
    round.finger = planeAt(plane, now);
    const events = drag(round, planeAt(plane, now), now);
    expect(events).toEqual([
      { type: "slip", why: "plane", at: expect.anything(), isUndone: false },
    ]);
  });

  it("놓치고 그린 별자리 → 다음 별자리가 더 늦게 뜬다", () => {
    const { round, now } = roundAt(2);
    draw(round, 1, now);
    lift(round, now);
    press(round, node(round, 0, now), now);
    draw(round, round.sky.path.length - 1, now);
    expect(tick(round, now + NEXT_CLEAN_MS + 10)).toEqual([]);
    expect(tick(round, now + NEXT_MS + 10)).toEqual([{ type: "next" }]);
  });
});

describe("round: 흐름", () => {
  it("연달아 잇는다 → 별이 밝아진다. 손을 떼면 꺼진다", () => {
    const { round, now } = roundAt(2);
    draw(round, BRIGHT_STREAK - 1, now);
    expect(isBright(round)).toBe(true);
    lift(round, now);
    expect(isBright(round)).toBe(false);
  });

  it("한참 못 나아간다 → 손 모양이 길을 보여 줄 때가 된다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    expect(needsHelp(round, HELP_MS - 1)).toBe(false);
    expect(needsHelp(round, HELP_MS + 1)).toBe(true);
  });

  it("별똥별을 잡는다 → 다음 별이 저절로 이어진다", () => {
    const { round, now } = roundAt(2);
    press(round, node(round, 0, now), now);
    round.comet = { from: { x: 0.5, y: 0.02 }, to: { x: 0.52, y: 0.04 }, bornAt: now };
    round.finger = { x: 0.5, y: 0.02 };
    const events = drag(round, { x: 0.5, y: 0.02 }, now);
    expect(events.map((event) => event.type)).toEqual(["comet", "link"]);
    expect(round.reached).toBe(2);
    expect(round.caught).toBe(1);
  });

  it("별똥별은 지나가면 사라진다", () => {
    const { round, now } = roundAt(2);
    round.comet = { from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, bornAt: now };
    expect(cometAt(round, now + COMET_MS / 2)).toEqual({ x: 0.5, y: 0.5 });
    expect(cometAt(round, now + COMET_MS + 1)).toBeNull();
  });
});

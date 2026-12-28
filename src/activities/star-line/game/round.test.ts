import { describe, expect, it } from "vitest";

import { STAR_LINE_GOAL } from "../goal";

import type { Round } from "./round";
import {
  BRIGHT_STREAK,
  COMET_MS,
  DASH_EVERY,
  GOAL,
  HELP_MS,
  NEXT_CLEAN_MS,
  NEXT_MS,
  PEEK_ON_MS,
  PEEK_RISE_MS,
  PEEK_STEP_MS,
  SLIP_PEEK_MS,
  STUN_MS,
  cometAt,
  drag,
  isBright,
  isGuided,
  isStunned,
  lift,
  litStars,
  markedStars,
  needsHelp,
  peekEnd,
  peekTime,
  press,
  startRound,
  targetStar,
  tick,
  tipStar,
} from "./round";
import { SWAT_MS, planeAt, starAt } from "./sky";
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
    expect(events).toEqual([
      {
        type: "slip",
        why: "star",
        at: expect.anything(),
        isUndone: true,
        star: round.sky.path[3],
      },
    ]);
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
      { type: "slip", why: "plane", at: expect.anything(), isUndone: false, star: null },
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

describe("round: 본 차례대로", () => {
  it("배우는 둘 → 이을 별이 내내 켜져 있다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    expect(markedStars(round, 0)).toEqual([round.sky.path[0]]);
    press(round, node(round, 0), 0);
    expect(markedStars(round, 9000)).toEqual([round.sky.path[1]]);
  });

  it("세 번째부터 → 다음 별 둘이 차례로 잠깐 비치고 꺼진다", () => {
    const { round, now } = roundAt(2),
      { path } = round.sky,
      shown = now + PEEK_RISE_MS;
    expect(round.sky.stage.peek).toBe(2);
    expect(markedStars(round, now)).toEqual([path[0]]);
    expect(markedStars(round, shown + 10)).toEqual([path[0], path[1]]);
    expect(markedStars(round, shown + PEEK_STEP_MS + 10)).toEqual([path[0], path[1], path[2]]);
    expect(markedStars(round, shown + PEEK_ON_MS + 10)).toEqual([path[0], path[2]]);
    expect(markedStars(round, peekEnd(round) + 10)).toEqual([path[0]]);
    expect(peekTime(round, 3)).toBeNull();
  });

  it("비춘 별을 다 이었다 → 바로 다음 묶음이 비친다", () => {
    const { round, now } = roundAt(2),
      { path } = round.sky,
      later = now + 3000;
    draw(round, 2, later);
    expect(peekTime(round, 3)).toBe(later);
    expect(markedStars(round, later + 10)).toEqual([path[3]]);
    expect(markedStars(round, peekEnd(round) + 10)).toEqual([]);
  });

  it("한 번에 비추는 것은 셋까지다", () => {
    for (let stage = 2; stage < GOAL; stage += 1) {
      const { round } = roundAt(stage);
      expect(round.sky.stage.peek).toBeGreaterThanOrEqual(2);
      expect(round.sky.stage.peek).toBeLessThanOrEqual(3);
    }
  });

  it("5초 헤맨다 → 닿은 데부터 다시 비춰 준다", () => {
    const { round, now } = roundAt(2),
      { path } = round.sky;
    draw(round, 1, now);
    const quiet = peekEnd(round) + HELP_MS;
    tick(round, quiet - 100);
    expect(markedStars(round, quiet - 100)).toEqual([]);
    tick(round, quiet + 20);
    expect(markedStars(round, quiet + 30)).toEqual([path[2]]);
  });

  it("같은 별자리에서 두 번 놓쳤다 → 그 별자리는 이을 별을 내내 짚어 준다", () => {
    const { round, now } = roundAt(2),
      { path } = round.sky;
    draw(round, 1, now);
    drag(round, node(round, 3, now), now);
    const again = round.stunUntil + 1;
    press(round, node(round, 0, again), again);
    drag(round, node(round, 3, again), again);
    expect(isGuided(round)).toBe(true);
    expect(markedStars(round, again + 60000)).toEqual([path[1]]);
  });

  it("손을 놓쳤다 → 못 잡는 동안 다시 비춰 준다", () => {
    const { round, now } = roundAt(2),
      { path } = round.sky,
      later = now + 3000;
    draw(round, 1, later);
    drag(round, node(round, 3, later), later);
    expect(markedStars(round, later + 10)).toEqual([]);
    expect(markedStars(round, later + SLIP_PEEK_MS + 10)).toEqual([path[1]]);
    expect(isStunned(round, later + SLIP_PEEK_MS + 10)).toBe(true);
  });
});

describe("round: 뒤쪽의 새 일", () => {
  it("쉬지 않고 넷을 잇는다 → 유성이 다음 별을 거저 이어 준다", () => {
    const { round, now } = roundAt(2);
    const events = draw(round, DASH_EVERY - 1, now),
      kinds = events.map((event) => event.type);
    expect(kinds.slice(-3)).toEqual(["link", "dash", "link"]);
    expect(events.at(-1)).toMatchObject({ isFree: true });
    expect(round.reached).toBe(DASH_EVERY + 1);
  });

  it("일곱 번째 → 비춰 준 뒤 고양이가 별 하나를 쳐서 옮긴다", () => {
    let moved = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const { round } = roundAt(6, seed),
        spots = round.sky.stars.map((star) => ({ ...star }));
      expect(round.sky.stage.hasCat).toBe(true);
      expect(tick(round, peekEnd(round))).toEqual([]);
      const at = peekEnd(round) + 300,
        [event] = tick(round, at);
      if (event?.type !== "swat") continue;
      moved += 1;
      // 방금 비춘 셋 가운데 하나가 옮겨 간다
      expect(round.sky.path.slice(1, 4)).toContain(event.star);
      const before = spots[event.star];
      expect(starAt(round.sky, event.star, at)).toEqual(before);
      const after = starAt(round.sky, event.star, at + SWAT_MS);
      expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(0.2);
      expect(tick(round, at + 5000).filter((event) => event.type === "swat")).toEqual([]);
    }
    expect(moved).toBeGreaterThan(8);
  });

  it("여덟 번째 → 별똥별이 비처럼 온다", () => {
    const { round, now } = roundAt(7);
    expect(round.sky.stage.isShower).toBe(true);
    press(round, node(round, 0, now), now);
    const seen = new Set<number>();
    for (let at = now; at < now + 12000; at += 50) {
      tick(round, at);
      if (round.comet) seen.add(round.comet.bornAt);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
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

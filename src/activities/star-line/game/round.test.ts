import { describe, expect, it } from "vitest";

import { STAR_LINE_GOAL } from "../goal";

import type { Round, RoundEvent } from "./round";
import {
  BRIGHT_MS,
  CUT_STUN_MS,
  GAUGE_FULL,
  GOAL,
  HELP_MS,
  MERCY_MS,
  NEXT_CLEAN_MS,
  NEXT_MS,
  STUN_MS,
  SWAT_AFTER,
  drag,
  glow,
  isStunned,
  lift,
  litStars,
  needsHelp,
  press,
  previewStar,
  startRound,
  targetStar,
  tick,
  tipStar,
} from "./round";
import type { Passer, PasserKind } from "./sky";
import { SWAT_MS, passerDue, starAt } from "./sky";
import type { Point } from "./view";
import { PHONE_ARENA } from "./view";

/** 별자리의 순서에서 n 번째 별의 자리 */
function node(round: Round, index: number, now = 0): Point {
  return starAt(round.sky, round.sky.path[index], now);
}

/** 첫 별을 누르고 count 개의 선을 곧게 잇는다 */
function draw(round: Round, count: number, now = 0): RoundEvent[] {
  if (round.reached === 0) press(round, node(round, 0, now), now);
  const upTo = round.reached + count;
  const events: RoundEvent[] = [];
  for (let i = round.reached; i < upTo; i += 1)
    events.push(...drag(round, node(round, i, now), now));
  return events;
}

/** 별자리 하나를 다 그리고(지나가는 것은 치워 두고) 다음 별자리가 뜰 때까지 보낸다. 지난 시간을 돌려준다 */
function finishSky(round: Round, now: number): number {
  round.sky.passers = [];
  round.gauge = 0;
  // 한 줄씩 천천히 — 반짝이 쌓여 유성이 나가지 않게
  let at = now;
  press(round, node(round, 0, at), at);
  while (round.phase === "draw") {
    at += BRIGHT_MS + 1;
    drag(round, node(round, round.reached, at), at);
  }
  const after = at + NEXT_MS + 1;
  tick(round, after);
  return after;
}

/** n 번째 굴곡까지 간 판(지나가는 것은 치워 둔다) */
function roundAt(stage: number, seed = 4): { round: Round; now: number } {
  const round = startRound(GOAL, seed, PHONE_ARENA);
  let now = 0;
  for (let i = 0; i < stage; i += 1) now = finishSky(round, now);
  round.sky.passers = [];
  round.swatAt = null;
  // 처음 끊기는 것을 봐주는 일은 이미 지나간 것으로 둔다(그 일만 보는 테스트가 따로 되돌린다)
  round.hasSeenCut = true;
  return { round, now };
}

/** 그 자리에 지금 떠 있는 것 하나를 하늘에 놓는다(now 에 at 을 지나간다) */
function hang(round: Round, at: Point, now: number, kind: PasserKind = "whale"): Passer {
  const passer: Passer = {
    kind,
    from: { x: at.x - 0.001, y: at.y },
    to: { x: at.x + 0.001, y: at.y },
    r: 0.08,
    departAt: now - 2000,
    crossMs: 4000,
    rest: 5000,
    extra: 0,
  };
  round.sky.passers = [passer];
  return passer;
}

function middle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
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
    expect(events[0]).toMatchObject({ type: "link", node: 0 });
    expect(round.isHeld).toBe(true);
    expect(tipStar(round)).toBe(round.sky.path[0]);
    expect(litStars(round)[round.sky.path[0]]).toBe(true);
  });

  it("첫 별이 아닌 데를 누른다 → 아무 일도 없다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    const events = press(round, node(round, 2), 0);
    expect(events).toEqual([{ type: "refuse", why: "first" }]);
    expect(round.reached).toBe(0);
  });

  it("누른 채 다음 별까지 긋는다 → 선이 남는다(빠르게 그어 한 번에 건너가도)", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    press(round, node(round, 0), 0);
    const events = drag(round, node(round, 1), 16);
    expect(events[0]).toMatchObject({ type: "link", node: 1 });
    expect(round.reached).toBe(2);
  });

  it("외울 것이 없다 → 이을 별은 늘 정해져 있고 그다음 별도 미리 보인다(시간이 흘러도, 놓쳐도)", () => {
    const { round, now } = roundAt(3);
    draw(round, 1, now);
    for (const later of [0, 3000, 20000]) {
      tick(round, now + later);
      expect(targetStar(round)).toBe(round.sky.path[2]);
      expect(previewStar(round)).toBe(round.sky.path[3]);
    }
  });

  it("마지막 별까지 잇는다 → 별자리의 이름이 불리고, 조금 뒤 다음 별자리가 뜬다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    const events = draw(round, round.sky.path.length - 1);
    expect(events.at(-1)).toMatchObject({ type: "named", isClean: true });
    expect(tick(round, NEXT_CLEAN_MS - 1)).toEqual([]);
    expect(tick(round, NEXT_CLEAN_MS + 1)).toEqual([{ type: "next" }]);
    expect(round.done).toBe(1);
    expect(round.reached).toBe(0);
  });

  it("여덟을 다 그린다 → 깬다", () => {
    const { round } = roundAt(GOAL);
    expect(round.phase).toBe("cleared");
  });

  it("목표 없이 논다 → 여덟을 넘겨도 계속 뜬다", () => {
    const round = startRound(null, 3, PHONE_ARENA, 0, GOAL);
    let now = 0;
    for (let i = 0; i < 3; i += 1) now = finishSky(round, now);
    expect(round.phase).toBe("draw");
    expect(round.done).toBe(GOAL + 3);
  });
});

describe("round: 손을 놓친다", () => {
  it("배우는 별자리에서 엉뚱한 별을 건드린다 → 벌 없이 알려만 준다", () => {
    const round = startRound(GOAL, 2, PHONE_ARENA);
    press(round, node(round, 0), 0);
    const events = drag(round, node(round, 2), 16);
    expect(events[0]).toMatchObject({ type: "nudge" });
    expect(round.isHeld).toBe(true);
  });

  it("엉뚱한 별을 건드린다 → 손을 놓치고 마지막 한 줄이 풀린다. 그동안은 못 잡는다", () => {
    const { round, now } = roundAt(2);
    draw(round, 2, now);
    const wrong = round.sky.stars.findIndex(
      (_, i) => !litStars(round)[i] && i !== targetStar(round),
    );
    round.finger = starAt(round.sky, wrong, now);
    const events = drag(round, starAt(round.sky, wrong, now), now);
    expect(events[0]).toMatchObject({ type: "slip", isUndone: true, star: wrong });
    expect(round.reached).toBe(2);
    expect(isStunned(round, now + STUN_MS[0] - 1)).toBe(true);
    expect(press(round, node(round, 1, now), now + 10)).toEqual([{ type: "refuse", why: "stun" }]);
    expect(isStunned(round, now + STUN_MS[0] + 1)).toBe(false);
  });

  it("긋다가 손을 뗀다 → 긋던 선만 사라진다. 그은 선도, 이을 별도, 게이지도 그대로고 도움도 없다", () => {
    const { round, now } = roundAt(3);
    draw(round, 2, now);
    const before = { reached: round.reached, gauge: round.gauge, brightAt: round.brightAt };
    for (let i = 0; i < 3; i += 1) {
      expect(lift(round)).toEqual([{ type: "drop" }]);
      press(round, node(round, 2, now), now + 50 * i);
    }
    expect(round.reached).toBe(before.reached);
    expect(round.gauge).toBe(before.gauge);
    expect(round.brightAt).toBe(before.brightAt);
    expect(round.slips).toBe(0);
    expect(round.isClean).toBe(true);
  });
});

describe("round: 때를 보고 긋는다", () => {
  it("지나가는 것이 이미 그은 선에 닿는다 → 그 선부터 끊기고, 끊긴 별부터 다시 잇는다", () => {
    const { round, now } = roundAt(3);
    draw(round, 3, now);
    hang(round, middle(node(round, 1, now), node(round, 2, now)), now);
    const events = tick(round, now);
    expect(events[0]).toMatchObject({ type: "cut", by: "whale", lost: 2, isFree: false });
    expect(round.reached).toBe(2);
    expect(round.isHeld).toBe(false);
    expect(targetStar(round)).toBe(round.sky.path[2]);
    expect(round.cutsBy.whale).toBe(1);
  });

  it("지나가는 것이 긋고 있는 선에 닿는다 → 긋던 선만 끊긴다", () => {
    const { round, now } = roundAt(3);
    draw(round, 1, now);
    const half = middle(node(round, 1, now), node(round, 2, now));
    hang(round, half, now);
    const events = drag(round, half, now);
    expect(events[0]).toMatchObject({ type: "cut", lost: 0 });
    expect(round.reached).toBe(2);
    expect(round.isHeld).toBe(false);
  });

  it("손끝 별을 누른 채 기다린다 → 그 위로 지나가도 끊기지 않는다", () => {
    const { round, now } = roundAt(3);
    draw(round, 1, now);
    hang(round, node(round, 1, now), now);
    round.sure = [1];
    expect(tick(round, now)).toEqual([]);
    expect(round.isHeld).toBe(true);
  });

  it("선에 안 닿고 지나간다 → 아무 일도 없다", () => {
    const { round, now } = roundAt(3);
    draw(round, 2, now);
    hang(round, { x: -1, y: -1 }, now);
    expect(tick(round, now)).toEqual([]);
    expect(round.reached).toBe(3);
  });

  it("처음 끊긴다(세 번째 별자리) → 보여 주기만 한다: 못 잡는 시간도 없고 놓친 것으로도 안 센다", () => {
    const { round, now } = roundAt(2);
    round.hasSeenCut = false;
    draw(round, 2, now);
    hang(round, middle(node(round, 0, now), node(round, 1, now)), now);
    const [first] = tick(round, now);
    expect(first).toMatchObject({ type: "cut", isFree: true });
    expect(isStunned(round, now + 1)).toBe(false);
    expect(round.slips).toBe(0);
    expect(round.isClean).toBe(true);
    press(round, node(round, 0, now), now);
    const [second] = drag(round, node(round, 1, now), now + 1);
    expect(second).toMatchObject({ type: "cut", isFree: false });
    expect(isStunned(round, now + CUT_STUN_MS - 1)).toBe(true);
    expect(round.slips).toBe(1);
  });

  it("끊기고 못 잡는 동안 → 더 끊기지 않는다", () => {
    const { round, now } = roundAt(3);
    draw(round, 3, now);
    hang(round, middle(node(round, 1, now), node(round, 2, now)), now);
    tick(round, now);
    hang(round, middle(node(round, 0, now), node(round, 1, now)), now);
    expect(tick(round, now + 10)).toEqual([]);
    expect(tick(round, now + CUT_STUN_MS + 1)[0]).toMatchObject({ type: "cut" });
  });

  it("같은 별자리에서 끊길수록 → 지나가는 것이 더 오래 쉬었다 온다(느린 손도 틈을 얻는다)", () => {
    const { round, now } = roundAt(3);
    draw(round, 2, now);
    const passer = hang(round, middle(node(round, 0, now), node(round, 1, now)), now),
      gone = passer.departAt + passer.crossMs + 1,
      before = passerDue(passer, gone);
    tick(round, now);
    expect(passerDue(passer, gone)).toBeCloseTo(before + MERCY_MS, 0);
  });

  it("끊기지 않고 그린 별자리 → 다음 별자리가 더 빨리 뜬다", () => {
    const { round, now } = roundAt(3);
    draw(round, 2, now);
    hang(round, middle(node(round, 0, now), node(round, 1, now)), now);
    tick(round, now);
    round.sky.passers = [];
    const later = now + CUT_STUN_MS + 1;
    press(round, node(round, 0, later), later);
    draw(round, round.sky.path.length - round.reached, later);
    expect(tick(round, later + NEXT_CLEAN_MS + 1)).toEqual([]);
    expect(tick(round, later + NEXT_MS + 1)).toEqual([{ type: "next" }]);
  });
});

describe("round: 밝을 때 닿는다", () => {
  it("이을 별은 켜진 직후 가장 밝고 식어 간다", () => {
    const { round, now } = roundAt(2);
    press(round, node(round, 0, now), now);
    expect(glow(round, now)).toBe(1);
    expect(glow(round, now + BRIGHT_MS / 2)).toBeCloseTo(0.5);
    expect(glow(round, now + BRIGHT_MS + 1)).toBe(0);
  });

  it("밝을 때 닿는다 → 반짝, 게이지가 찬다. 식은 뒤에 닿는다 → 이어지기만 한다(벌 없음)", () => {
    const { round, now } = roundAt(2);
    press(round, node(round, 0, now), now);
    const [bright] = drag(round, node(round, 1, now), now + BRIGHT_MS - 1);
    expect(bright).toMatchObject({ type: "link", isBright: true, gauge: 1 });
    const late = now + BRIGHT_MS * 2 + 5;
    const [dim] = drag(round, node(round, 2, late), late);
    expect(dim).toMatchObject({ type: "link", isBright: false, gauge: 1 });
    expect(round.slips).toBe(0);
  });

  it("반짝 넷 → 유성이 다음 선 하나를 거저 잇고 게이지가 빈다. 그 선은 끊기지 않는다", () => {
    const { round, now } = roundAt(3);
    const events = draw(round, GAUGE_FULL, now),
      dash = events.findIndex((event) => event.type === "dash");
    expect(events[dash + 1]).toMatchObject({ type: "link", isFree: true });
    expect(round.reached).toBe(GAUGE_FULL + 2);
    expect(round.gauge).toBe(0);
    const last = round.reached - 1;
    hang(round, middle(node(round, last - 1, now), node(round, last, now)), now);
    expect(tick(round, now)).toEqual([]);
  });

  it("끊기면 게이지가 빈다", () => {
    const { round, now } = roundAt(3);
    draw(round, 3, now);
    expect(round.gauge).toBe(3);
    hang(round, middle(node(round, 0, now), node(round, 1, now)), now);
    tick(round, now);
    expect(round.gauge).toBe(0);
  });
});

describe("round: 뒤쪽의 새 일", () => {
  it("일곱 번째 → 조금 뒤 고양이가 아직 안 이은 별 하나를 쳐서 옮긴다", () => {
    const round = startRound(GOAL, 4, PHONE_ARENA);
    let now = 0;
    for (let i = 0; i < 6; i += 1) now = finishSky(round, now);
    round.sky.passers = [];
    const star = round.sky.path[round.swatNode],
      before = starAt(round.sky, star, now);
    expect(tick(round, now + SWAT_AFTER - 10)).toEqual([]);
    const at = now + SWAT_AFTER + 1;
    expect(tick(round, at)).toEqual([{ type: "swat", star }]);
    const after = starAt(round.sky, star, at + SWAT_MS + 1);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(0.2);
  });

  it("여덟 번째 → 별똥별 셋이 지나간다", () => {
    const round = startRound(GOAL, 4, PHONE_ARENA);
    let now = 0;
    for (let i = 0; i < 7; i += 1) now = finishSky(round, now);
    expect(round.sky.passers.map((passer) => passer.kind)).toEqual(["meteor", "meteor", "meteor"]);
  });

  it("한참 못 나아간다 → 손 모양이 긋는 법을 다시 보여 줄 때가 된다", () => {
    const round = startRound(GOAL, 1, PHONE_ARENA);
    expect(needsHelp(round, HELP_MS - 1)).toBe(false);
    expect(needsHelp(round, HELP_MS + 1)).toBe(true);
  });
});

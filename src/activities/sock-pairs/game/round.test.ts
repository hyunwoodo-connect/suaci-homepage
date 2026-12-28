import { describe, expect, it } from "vitest";

import { SOCK_PAIRS_GOAL } from "../goal";

import { GOAL, seeded } from "./kinds";
import { CAT_LIMIT, CELLS, MIN_VIEW_MS, PEEK_MS, Round, SCOLD_MS } from "./round";
import type { Card } from "./round";
import { CLUMSY, SHARP, afterHold, mash, play } from "./testing/player";

/** 하나도 안 틀리는 손이 한 판에 뒤집는 판의 수: (3×2−1) + (4×2−1) + (5×2−2) */
const PAR_TURNS = 20;

const downCards = (round: Round): Card[] => [...round.cards.values()].filter((card) => !card.isUp);
const types = (events: { type: string }[]) => events.map((event) => event.type);

/** 고양이가 올 때까지(둘째 빨래) 안 틀리고 갠 판 */
function untilCat(seed: number) {
  const round = new Round(seeded(seed));
  let now = 0;
  while (!round.isCatHere) {
    const cards = downCards(round),
      seen = cards.filter((card) => card.kind !== null),
      known = seen.find((card) => seen.some((other) => other !== card && other.kind === card.kind)),
      first = known ?? cards.find((card) => card.kind === null)!;
    now = afterHold(now);
    round.tap(first.id, now);
    const rest = downCards(round),
      second =
        rest.find((card) => card.kind === first.kind) ?? rest.find((card) => card.kind === null)!;
    round.tap(second.id, now + 1);
  }
  return { round, now: afterHold(now) };
}

/** 지금 판에서 '아까 본 것을 또 뒤집는' 틀린 두 번 누르기 */
function missOnce(round: Round, now: number) {
  const seen = downCards(round).filter((card) => card.kind !== null),
    first = seen[0],
    second = seen.find((card) => card.kind !== first.kind)!;
  round.tap(first.id, now);
  return round.tap(second.id, now + 1);
}

/** 무늬가 다른 본 양말이 둘 이상 깔릴 때까지 안 틀리고 갠다(고양이가 세는 것 없이) */
function explore(round: Round, start: number): number {
  let now = start;
  for (;;) {
    const cards = downCards(round),
      seen = cards.filter((card) => card.kind !== null),
      kinds = new Set(seen.map((card) => card.kind));
    if (kinds.size >= 2) return afterHold(now);
    const known = seen.find((card) =>
        seen.some((other) => other !== card && other.kind === card.kind),
      ),
      first = known ?? cards.find((card) => card.kind === null)!;
    now = afterHold(now);
    round.tap(first.id, now);
    const rest = downCards(round),
      second =
        rest.find((card) => card.kind === first.kind) ?? rest.find((card) => card.kind === null)!;
    round.tap(second.id, now + 1);
  }
}

describe("round", () => {
  it("목표의 수는 시작 화면의 수와 같다", () => {
    expect(SOCK_PAIRS_GOAL.count).toBe(GOAL);
  });

  it("처음에는 양말 여섯이 엄지 가까운 자리에 깔린다", () => {
    const round = new Round(seeded(1));
    const cells = [...round.cards.values()].map((card) => card.cell);
    expect(cells).toHaveLength(6);
    expect(Math.max(...cells)).toBeLessThan(8);
  });

  it("첫 손짓은 늘 뒤집힌다, 둘째 판에는 아까 본 양말의 짝이 나온다(첫 10초 안의 성공)", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const round = new Round(seeded(seed)),
        [a, b, c] = downCards(round);
      expect(types(round.tap(a.id, 0))).toEqual(["flip"]);
      expect(types(round.tap(b.id, 300))).toEqual(["flip", "miss"]);
      const third = round.tap(c.id, 1500).find((event) => event.type === "flip");
      expect([a.kind, b.kind]).toContain(third?.type === "flip" ? third.kind : null);
    }
  });

  it("하나도 안 틀리는 손: 어느 판이든 정확히 PAR_TURNS 판에 깬다(운이 기록을 가르지 않는다)", () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const played = play(new Round(seeded(seed)), SHARP, seeded(seed + 1));
      expect(played.round.isCleared).toBe(true);
      expect(played.turns).toBe(PAR_TURNS);
    }
  });

  it("처음 보는 양말 둘이 우연히 짝인 일은 없다(안 본 것이 더 남아 있는 한)", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const round = new Round(seeded(seed)),
        [a, b] = downCards(round);
      round.tap(a.id, 0);
      expect(types(round.tap(b.id, 1))).toEqual(["flip", "miss"]);
    }
  });

  it("안 본 양말의 수와 남은 무늬의 수가 늘 맞는다 → 깰 수 없는 판이 없다", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const played = play(new Round(seeded(seed)), CLUMSY, seeded(seed + 7));
      expect(played.round.isCleared).toBe(true);
      expect(played.round.cards.size).toBe(0);
      expect(played.round.count).toBe(GOAL);
    }
  });

  it("앞 통이 한 켤레 남으면 다음 통이 쏟아진다, 고양이는 둘째 통과 같이 온다", () => {
    const played = play(new Round(seeded(3)), SHARP, seeded(4));
    const loads = played.events.filter((event) => event.type === "load");
    expect(loads.map((event) => (event.type === "load" ? event.ids.length : 0))).toEqual([8, 10]);
    const order = types(played.events).filter((type) => type === "load" || type === "cat");
    expect(order).toEqual(["load", "cat", "load"]);
  });

  it("찾는 중(둘 다 처음 보는 양말)에 안 맞은 것은 고양이가 세지 않는다", () => {
    const { round, now } = untilCat(5);
    const unseen = downCards(round).filter((card) => card.kind === null);
    round.tap(unseen[0].id, now);
    const events = round.tap(unseen[1].id, now + 1);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: false });
    expect(round.catStrikes).toBe(0);
  });

  it("첫 통(고양이 오기 전)에는 아까 본 것을 틀려도 벌이 없다", () => {
    const round = new Round(seeded(2)),
      [a, b, c] = downCards(round);
    round.tap(a.id, 0);
    round.tap(b.id, 1);
    round.tap(c.id, afterHold(1));
    const wrong = c.kind === a.kind ? b : a;
    const events = round.tap(wrong.id, afterHold(1) + 1);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: false });
    expect(round.isBlocked(afterHold(1) + 2)).toBe(false);
  });

  it("고양이가 온 뒤 아까 본 것을 틀리면 손이 묶인다(그동안 누른 것은 안 먹는다)", () => {
    const { round, now: start } = untilCat(5);
    const now = explore(round, start);
    const events = missOnce(round, now);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: true, strikes: 1 });
    const other = downCards(round)[0];
    expect(types(round.tap(other.id, now + SCOLD_MS - 10))).toEqual(["blocked"]);
    expect(types(round.tap(other.id, now + SCOLD_MS + 10))).toEqual(["close", "flip"]);
  });

  it("이어서 CAT_LIMIT 번 놓치면 고양이가 서랍에서 한 켤레를 도로 꺼낸다", () => {
    const { round, now: start } = untilCat(5);
    let now = explore(round, start);
    const before = round.count,
      cards = round.cards.size;
    let last: { type: string }[] = [];
    for (let k = 0; k < CAT_LIMIT; k += 1) {
      last = missOnce(round, now);
      now = afterHold(now);
    }
    expect(types(last)).toContain("swipe");
    expect(round.count).toBe(before - 1);
    expect(round.cards.size).toBe(cards + 2);
    expect(round.catStrikes).toBe(0);
  });

  it("맞추면 고양이가 센 수가 처음으로 돌아간다", () => {
    const { round, now: start } = untilCat(5);
    let now = explore(round, start);
    missOnce(round, now);
    missOnce(round, afterHold(now));
    expect(round.catStrikes).toBe(2);
    now = afterHold(afterHold(now));
    play(round, SHARP, seeded(1), 2);
    expect(round.catStrikes).toBe(0);
  });

  it("찾는 중에 안 맞은 둘은 다음 양말을 누르면 바로 덮인다 — 단, 볼 틈(MIN_VIEW_MS)은 준다", () => {
    const round = new Round(seeded(9)),
      [a, b, c] = downCards(round);
    round.tap(a.id, 0);
    round.tap(b.id, 100);
    expect(round.tap(c.id, 100 + MIN_VIEW_MS - 1)).toEqual([]);
    expect(types(round.tap(c.id, 100 + MIN_VIEW_MS))).toEqual(["close", "flip"]);
  });

  it("가만히 두면 안 맞은 둘이 덮일 뿐 아무것도 깨지지 않는다", () => {
    const round = new Round(seeded(9)),
      [a, b] = downCards(round);
    round.tap(a.id, 0);
    round.tap(b.id, 100);
    expect(types(round.settle(100 + PEEK_MS))).toEqual(["close"]);
    expect(round.settle(10 * 60 * 1000)).toEqual([]);
    expect(round.count).toBe(0);
  });

  it("같은 자리 연타: 열린 양말을 또 눌러도 아무 일도 없다", () => {
    const round = new Round(seeded(9)),
      [a] = downCards(round);
    round.tap(a.id, 0);
    for (let k = 1; k <= 200; k += 1) expect(round.tap(a.id, k * 50)).toEqual([]);
    expect(round.count).toBe(0);
    expect(round.openId).toBe(a.id);
  });

  it("마구 누르기: 10분(4,800번)을 눌러도 깨지지 않는다", () => {
    let best = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const played = mash(new Round(seeded(seed)), seeded(seed + 100), 4800);
      expect(played.round.isCleared).toBe(false);
      best = Math.max(best, played.round.count);
    }
    // 서랍이 반도 차지 않는다 — 고양이가 넣는 족족 꺼낸다
    expect(best).toBeLessThan(GOAL - 2);
  });

  it("판 위의 양말은 자리 수(CELLS)를 넘지 않는다(마구 눌러 고양이가 다 꺼내도)", () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const played = mash(new Round(seeded(seed)), seeded(seed + 100), 2000);
      const cells = [...played.round.cards.values()].map((card) => card.cell);
      expect(new Set(cells).size).toBe(cells.length);
      expect(Math.max(...cells)).toBeLessThan(CELLS);
    }
  });

  it("잘하는 손과 서툰 손의 기록이 갈린다: 잘하는 손 1분 안, 서툰 손도 2분 안", () => {
    const sharp: number[] = [],
      clumsy: number[] = [];
    for (let seed = 0; seed < 100; seed += 1) {
      sharp.push(play(new Round(seeded(seed)), SHARP, seeded(seed + 1)).ms);
      clumsy.push(play(new Round(seeded(seed)), CLUMSY, seeded(seed + 1)).ms);
    }
    const worstSharp = Math.max(...sharp),
      bestClumsy = Math.min(...clumsy),
      sorted = [...clumsy].sort((x, y) => x - y),
      typicalClumsy = sorted[90];
    expect(worstSharp).toBeLessThan(60_000);
    expect(bestClumsy).toBeGreaterThan(worstSharp);
    expect(typicalClumsy).toBeLessThan(120_000);
  });
});

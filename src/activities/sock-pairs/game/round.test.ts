import { describe, expect, it } from "vitest";

import { SOCK_PAIRS_GOAL } from "../goal";

import { GOAL, seeded } from "./kinds";
import {
  CAT_AFTER,
  CAT_LIMIT,
  CELLS,
  HIDEOUTS,
  MIN_VIEW_MS,
  PEEK_MS,
  Round,
  SCOLD_MS,
  LAST_SWAPS,
  SIT_NUDGES,
  STIR_AT,
  STIR_MS,
  SWAP_CARDS,
  SWIPE_MAX,
} from "./round";
import type { Card, RoundEvent } from "./round";
import {
  CLUMSY,
  FUMBLING,
  SHARP,
  SWAP_WATCH_MS,
  afterHold,
  mash,
  play,
  sweep,
} from "./testing/player";

/** 하나도 안 틀리는 손이 한 판에 뒤집는 판의 수: (거저 1 + 2×2−1) + (4×2−1) + (5×2−2) + (5×2−2) */
const PAR_TURNS = 27;

const downCards = (round: Round): Card[] => [...round.cards.values()].filter((card) => !card.isUp);
const types = (events: { type: string }[]) => events.map((event) => event.type);

/** 고양이가 올 때까지(세 켤레) 안 틀리고 갠 판 */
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

/** 서툰 손 스무 판에서 맞춘 것마다: 고양이가 센 수의 앞뒤와, 바로 앞 판에서 혼났는가 */
function matchesOfClumsyHands() {
  const out: { before: number; after: number; wasScolded: boolean }[] = [];
  for (let seed = 0; seed < 20; seed += 1) {
    const played = play(new Round(seeded(seed)), CLUMSY, seeded(seed + 1));
    let strikes = 0,
      wasScolded = false;
    for (const event of played.events) {
      if (event.type === "swipe") strikes = 0;
      if (event.type === "miss") {
        strikes = event.strikes;
        wasScolded = event.isMissed;
      }
      if (event.type !== "match") continue;
      out.push({ before: strikes, after: event.strikes, wasScolded });
      strikes = event.strikes;
      wasScolded = false;
    }
  }
  return out;
}

/** 마지막 한 켤레만 남을 때까지 안 틀리고 갠 판: 없어진 한 짝(lost)·숨은 곳(place)·남은 한 짝(free) */
function untilLost(seed: number) {
  const round = new Round(seeded(seed)),
    events: RoundEvent[] = [];
  let now = 0;
  while (round.lostId === null) {
    const played = play(round, SHARP, seeded(1), 2, now);
    now = played.ms;
    events.push(...played.events);
  }
  const lost = round.cards.get(round.lostId)!,
    free = [...round.cards.values()].find((card) => card !== lost)!,
    hidden = events.find((event) => event.type === "lost")!,
    place = hidden.type === "lost" ? hidden.place : "cat";
  return { round, now: afterHold(now), lost, free, place };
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

  it("처음에는 양말 여섯이 아래 네 줄 안에 깔린다(맨 윗줄은 비운다)", () => {
    const round = new Round(seeded(1));
    const cells = [...round.cards.values()].map((card) => card.cell);
    expect(cells).toHaveLength(6);
    expect(Math.max(...cells)).toBeLessThan(12);
  });

  it("첫 두 장은 무엇을 눌러도 맞는다(첫 손짓의 성공)", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const round = new Round(seeded(seed)),
        cards = downCards(round),
        a = cards[seed % 6],
        b = cards[(seed + 1 + (seed % 5)) % 6];
      expect(types(round.tap(a.id, 0))).toEqual(["flip"]);
      expect(types(round.tap(b.id, 300))).toEqual(["flip", "match"]);
      expect(round.count).toBe(1);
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
        [a, b, c, d] = downCards(round);
      round.tap(a.id, 0);
      round.tap(b.id, 1);
      round.tap(c.id, 2);
      expect(types(round.tap(d.id, 3))).toEqual(["flip", "miss"]);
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

  it("앞 통이 한 켤레 남으면 다음 통이 쏟아진다, 고양이는 세 켤레를 넣은 뒤에 온다", () => {
    const played = play(new Round(seeded(3)), SHARP, seeded(4));
    const loads = played.events.filter((event) => event.type === "load");
    expect(loads.map((event) => (event.type === "load" ? event.ids.length : 0))).toEqual([
      8, 10, 10,
    ]);
    const order = types(played.events).filter((type) => type === "load" || type === "cat");
    expect(order).toEqual(["load", "cat", "load", "load"]);
    const catAt = played.events.findIndex((event) => event.type === "cat"),
      before = played.events.slice(0, catAt).filter((event) => event.type === "match");
    expect(before).toHaveLength(CAT_AFTER);
  });

  it("찾는 중(둘 다 처음 보는 양말)에 안 맞은 것은 고양이가 세지 않는다", () => {
    const { round, now } = untilCat(5);
    const unseen = downCards(round).filter((card) => card.kind === null);
    round.tap(unseen[0].id, now);
    const events = round.tap(unseen[1].id, now + 1);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: false });
    expect(round.catStrikes).toBe(0);
  });

  it("고양이가 오기 전에는 아까 본 것을 틀려도 벌이 없다", () => {
    const round = new Round(seeded(2)),
      [a, b, c, d, e] = downCards(round);
    round.tap(a.id, 0);
    round.tap(b.id, 1);
    round.tap(c.id, 2);
    round.tap(d.id, 3);
    const later = afterHold(3);
    round.tap(c.id, later);
    const events = round.tap(e.id, later + 1);
    expect(round.isCatHere).toBe(false);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: false });
    expect(round.isBlocked(later + 2)).toBe(false);
  });

  it("고양이가 온 뒤: 아까 본 양말을 첫 장으로 다시 열고 틀리면 센다(한 장을 쥐고 훑는 손)", () => {
    const { round, now: start } = untilCat(5);
    const now = explore(round, start),
      anchor = downCards(round).find((card) => card.kind !== null)!,
      unseen = downCards(round).find((card) => card.kind === null)!;
    round.tap(anchor.id, now);
    const events = round.tap(unseen.id, now + 1);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: true, strikes: 1 });
  });

  it("놓친 짝을 이미 봤으면 그 양말을 알려 준다(왜 틀렸는지 보이게)", () => {
    const { round, now: start } = untilCat(5);
    let now = start;
    const knownPair = () => {
      const seen = downCards(round).filter((card) => card.kind !== null);
      return seen.find((card) => seen.some((other) => other !== card && other.kind === card.kind));
    };
    // 안 본 양말을 둘씩 열어(벌 없음) 둘 다 본 짝이 생길 때까지 간다
    while (!knownPair()) {
      const [a, b] = downCards(round).filter((card) => card.kind === null);
      round.tap(a.id, now);
      round.tap(b.id, now + 1);
      now = afterHold(now);
    }
    const first = knownPair()!,
      mate = downCards(round).find((card) => card !== first && card.kind === first.kind)!,
      wrong = downCards(round).find((card) => card.kind !== first.kind)!;
    round.tap(first.id, now);
    const events = round.tap(wrong.id, now + 1);
    expect(events.at(-1)).toMatchObject({ type: "miss", isMissed: true, mate: mate.id });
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

  it("CAT_LIMIT 번 놓치면 고양이가 서랍에서 한 켤레를 도로 꺼낸다 — 꺼낸 양말은 무늬 그대로 판에 놓인다", () => {
    const { round, now: start } = untilCat(5);
    let now = explore(round, start);
    const before = round.count,
      cards = round.cards.size;
    let last: RoundEvent[] = [];
    for (let k = 0; k < CAT_LIMIT; k += 1) {
      last = missOnce(round, now);
      now = afterHold(now);
    }
    expect(types(last)).toContain("swipe");
    expect(round.count).toBe(before - 1);
    expect(round.cards.size).toBe(cards + 2);
    expect(round.catStrikes).toBe(0);
    const swipe = last.find((event) => event.type === "swipe");
    if (swipe?.type !== "swipe") throw new Error("고양이가 꺼내지 않았다");
    const back = swipe.ids.map((id) => round.cards.get(id)?.kind);
    expect(back).toEqual([swipe.kind, swipe.kind]);
  });

  it("맞추면 고양이가 센 수가 하나 준다(0 아래로는 안 간다)", () => {
    const paid = matchesOfClumsyHands().filter((match) => !match.wasScolded);
    expect(paid.some((match) => match.before > 0)).toBe(true);
    for (const match of paid) expect(match.after).toBe(Math.max(0, match.before - 1));
  });

  it("혼난 바로 다음에 맞춘 것은 갚은 것으로 치지 않는다(혼나고 맞추기를 번갈아 하는 손이 벌을 못 턴다)", () => {
    const unpaid = matchesOfClumsyHands().filter((match) => match.wasScolded);
    expect(unpaid.length).toBeGreaterThan(0);
    for (const match of unpaid) expect(match.after).toBe(match.before);
  });

  it("훑기(한 장을 쥐고 나머지를 차례로 누르기): 삼백 판을 3분씩 해도 한 판도 못 깬다", () => {
    let cleared = 0,
      best = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const played = sweep(new Round(seeded(seed)), 180_000);
      if (played.round.isCleared) cleared += 1;
      best = Math.max(best, played.round.count);
    }
    expect(cleared).toBe(0);
    expect(best).toBeLessThan(GOAL / 2);
  });

  it("마지막 빨래의 끝에는 맞출 때마다 고양이가 덮인 양말 두 장의 자리를 바꾼다(그 전에는 안 바꾼다)", () => {
    let swaps = 0;
    for (let seed = 0; seed < 50; seed += 1) {
      const round = new Round(seeded(seed)),
        rng = seeded(seed + 1);
      let now = 0;
      while (!round.isCleared) {
        const cells = new Map([...round.cards.values()].map((card) => [card.id, card.cell])),
          played = play(round, SHARP, rng, 2, now);
        now = played.ms;
        for (const event of played.events) {
          if (event.type !== "swap") continue;
          swaps += 1;
          const a = round.cards.get(event.a)!,
            b = round.cards.get(event.b)!,
            left = downCards(round).length;
          expect([event.toA, event.toB]).toEqual([cells.get(b.id), cells.get(a.id)]);
          cells.set(a.id, event.toA);
          cells.set(b.id, event.toB);
          expect(a.kind).not.toBeNull();
          expect(a.kind).not.toBe(b.kind);
          expect(left).toBeGreaterThanOrEqual(SWAP_CARDS.min);
          expect(left).toBeLessThanOrEqual(SWAP_CARDS.max);
          expect(round.count).toBeGreaterThanOrEqual(GOAL - 3);
        }
      }
    }
    // 한 판에 한 번은 넘게 온다
    expect(swaps).toBeGreaterThan(50);
  });

  it("두 켤레(덮인 넉 장)가 남으면 잇달아 두 번 바꾼다 — 같은 둘을 되돌리지 않고, 한 장은 두 번 옮긴다", () => {
    let doubles = 0;
    for (let seed = 0; seed < 50; seed += 1) {
      const round = new Round(seeded(seed)),
        rng = seeded(seed + 1);
      let now = 0,
        last: RoundEvent[] = [];
      while (round.count < GOAL - 2) {
        const played = play(round, SHARP, rng, 2, now);
        now = played.ms;
        last = played.events.filter((event) => event.type === "swap");
      }
      expect(downCards(round)).toHaveLength(LAST_SWAPS.cards);
      // 넉 장 가운데 본 양말이 하나도 없으면 바꿀 것이 없다(따라갈 것이 없다)
      if (last.length === 0) continue;
      doubles += 1;
      expect(last).toHaveLength(LAST_SWAPS.times);
      const [first, second] = last as Extract<RoundEvent, { type: "swap" }>[],
        again = [second.a, second.b].filter((id) => id === first.a || id === first.b);
      expect(again).toHaveLength(1);
    }
    expect(doubles).toBeGreaterThan(35);
  });

  it("잘하는 손: 자리 바꾸기는 한 판에 세 번을 넘지 않는다(지켜보는 시간이 기록을 5초 넘게 늘리지 않는다)", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const played = play(new Round(seeded(seed)), SHARP, seeded(seed + 1)),
        swaps = played.events.filter((event) => event.type === "swap");
      expect(swaps.length).toBeLessThanOrEqual(1 + LAST_SWAPS.times);
      expect(swaps.length * SWAP_WATCH_MS).toBeLessThan(5000);
    }
  });

  it("보고 누르는 서툰 손: 고양이가 꺼내 가는 것은 한 판에 SWIPE_MAX 번까지다", () => {
    const blank = { ...SHARP, recall: 0 };
    for (const hand of [CLUMSY, FUMBLING, blank]) {
      for (let seed = 0; seed < 100; seed += 1) {
        const played = play(new Round(seeded(seed)), hand, seeded(seed + 1), 2000),
          swipes = played.events.filter((event) => event.type === "swipe");
        expect(swipes.length).toBeLessThanOrEqual(SWIPE_MAX);
      }
    }
  });

  it("훑는 손·마구 누르는 손(맞춘 것보다 놓친 것이 많다)에게는 두 번을 넘겨서도 꺼낸다", () => {
    const swept = sweep(new Round(seeded(1)), 180_000),
      mashed = mash(new Round(seeded(1)), seeded(101), 4800),
      swipesOf = (events: RoundEvent[]) => events.filter((event) => event.type === "swipe").length;
    expect(swipesOf(swept.events)).toBeGreaterThan(SWIPE_MAX);
    expect(swipesOf(mashed.events)).toBeGreaterThan(SWIPE_MAX);
  });

  it("마지막 한 켤레가 남으면 한 짝이 없어진다 — 남은 한 장도, 없어진 한 장도 눌러서는 끝나지 않는다", () => {
    const { round, now, lost, free } = untilLost(3);
    expect(round.count).toBe(GOAL - 1);
    expect(round.cards.size).toBe(2);
    expect(round.tap(lost.id, now)).toEqual([]);
    expect(types(round.tap(free.id, now))).toEqual(["flip"]);
    expect(round.tap(lost.id, now + 500)).toEqual([]);
    expect(round.settle(now + 10 * 60 * 1000)).toEqual([]);
    expect(round.isCleared).toBe(false);
  });

  it("없어진 한 짝은 숨은 곳을 뒤져야 나온다 — 다른 곳은 비어 있고, 고양이 밑이면 SIT_NUDGES 번 쳐야 한다", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { round, now, lost, free, place } = untilLost(seed);
      for (const other of HIDEOUTS.filter((each) => each !== place))
        expect(round.search(other, now)).toEqual([{ type: "empty", place: other }]);
      const pats = place === "cat" ? SIT_NUDGES : 1;
      for (let left = pats - 1; left > 0; left -= 1)
        expect(round.search(place, now)).toEqual([{ type: "nudge", id: lost.id, left }]);
      expect(round.search(place, now)).toEqual([{ type: "found", id: lost.id, place }]);
      expect(round.lostId).toBeNull();
      expect(round.search(place, now)).toEqual([]);
      round.tap(lost.id, now + 2000);
      expect(types(round.tap(free.id, now + 2500))).toEqual(["flip", "match", "clear"]);
    }
  });

  it("세 곳이 다 쓰인다(판마다 숨는 곳이 다르다)", () => {
    const places = new Set<string>();
    for (let seed = 0; seed < 24; seed += 1) places.add(untilLost(seed).place);
    expect([...places].sort()).toEqual([...HIDEOUTS].sort());
  });

  it("STIR_AT 켤레를 넣으면 고양이가 판을 흔든다 — 덮인 양말 두 쌍이 자리를 바꾸고 손이 STIR_MS 동안 묶인다. 한 판에 한 번뿐이다", () => {
    for (const seed of [1, 2, 3]) {
      const round = new Round(seeded(seed)),
        cellsBefore = new Map<number, number>();
      let now = 0,
        stirs: RoundEvent[] = [];
      while (stirs.length === 0 && !round.isCleared) {
        for (const card of round.cards.values()) cellsBefore.set(card.id, card.cell);
        const played = play(round, SHARP, seeded(1), 1, now);
        now = played.ms;
        stirs = played.events.filter((event) => event.type === "stir");
      }
      expect(round.count).toBe(STIR_AT);
      const [stir] = stirs;
      if (stir.type !== "stir") throw new Error("흔들지 않았다");
      expect(stir.swaps.length).toBeGreaterThanOrEqual(1);
      for (const trade of stir.swaps) {
        expect(round.cards.get(trade.a)!.cell).toBe(cellsBefore.get(trade.b));
        expect(round.cards.get(trade.b)!.cell).toBe(cellsBefore.get(trade.a));
        expect(round.cards.get(trade.a)!.isUp).toBe(false);
      }
      // 손은 바뀌는 쌍마다 SWAP_WATCH_MS 씩 지켜봤다 — 그만큼 앞이 흔든 때다
      const stirredAt = now - stir.swaps.length * SWAP_WATCH_MS;
      expect(round.isBlocked(stirredAt + STIR_MS - 1)).toBe(true);
      expect(round.isBlocked(stirredAt + STIR_MS)).toBe(false);
      const rest = play(round, SHARP, seeded(2), 400, now + STIR_MS);
      expect(rest.events.filter((event) => event.type === "stir")).toHaveLength(0);
      expect(round.isCleared).toBe(true);
    }
  });

  it("찾는 중에 안 맞은 둘은 다음 양말을 누르면 바로 덮인다 — 단, 볼 틈(MIN_VIEW_MS)은 준다", () => {
    const round = new Round(seeded(9)),
      [gift, mate, a, b, c] = downCards(round);
    round.tap(gift.id, 0);
    round.tap(mate.id, 0);
    round.tap(a.id, 0);
    round.tap(b.id, 100);
    expect(round.tap(c.id, 100 + MIN_VIEW_MS - 1)).toEqual([]);
    expect(types(round.tap(c.id, 100 + MIN_VIEW_MS))).toEqual(["close", "flip"]);
  });

  it("가만히 두면 안 맞은 둘이 덮일 뿐 아무것도 깨지지 않는다", () => {
    const round = new Round(seeded(9)),
      [gift, mate, a, b] = downCards(round);
    round.tap(gift.id, 0);
    round.tap(mate.id, 0);
    round.tap(a.id, 0);
    round.tap(b.id, 100);
    expect(types(round.settle(100 + PEEK_MS))).toEqual(["close"]);
    expect(round.settle(10 * 60 * 1000)).toEqual([]);
    expect(round.count).toBe(1);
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

  it("외우지 않고 들썩이는 짝만 보고 치는 손은 같은 빠르기의 외우는 손보다 훨씬 느리다", () => {
    let sharp = 0,
      blank = 0;
    for (let seed = 0; seed < 50; seed += 1) {
      sharp += play(new Round(seeded(seed)), SHARP, seeded(seed + 1)).ms;
      blank += play(new Round(seeded(seed)), { ...SHARP, recall: 0 }, seeded(seed + 1), 2000).ms;
    }
    expect(blank).toBeGreaterThan(sharp * 1.7);
  });

  it("잘하는 손과 서툰 손의 기록이 갈린다: 잘하는 손(사람 추정) 40~60초, 서툰 손도 2분 안", () => {
    const sharp: number[] = [],
      clumsy: number[] = [];
    for (let seed = 0; seed < 100; seed += 1) {
      sharp.push(play(new Round(seeded(seed)), SHARP, seeded(seed + 1)).ms);
      clumsy.push(play(new Round(seeded(seed)), CLUMSY, seeded(seed + 1)).ms);
    }
    const worstSharp = Math.max(...sharp),
      bestSharp = Math.min(...sharp),
      bestClumsy = Math.min(...clumsy),
      sorted = [...clumsy].sort((x, y) => x - y),
      typicalClumsy = sorted[90];
    expect(bestSharp).toBeGreaterThan(40_000);
    expect(worstSharp).toBeLessThan(60_000);
    expect(bestClumsy).toBeGreaterThan(worstSharp);
    expect(typicalClumsy).toBeLessThan(120_000);
  });

  it("아주 서툰 손(여섯 장만 기억, 헛누름, 1.5초)도 열에 아홉은 2분 30초 안에 깬다", () => {
    const times: number[] = [];
    for (let seed = 0; seed < 100; seed += 1)
      times.push(play(new Round(seeded(seed)), FUMBLING, seeded(seed + 1), 2000).ms);
    const sorted = [...times].sort((x, y) => x - y);
    expect(sorted[90]).toBeLessThan(150_000);
  });
});

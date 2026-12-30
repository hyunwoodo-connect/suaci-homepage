import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { GOAL, TWINS } from "./kinds";
import type { Hunt, Place, RoundEvent } from "./round";
import {
  CAT_LIMIT,
  FOUND_MS,
  JUNK_MS,
  NOOKS,
  Round,
  SLIP_MS,
  SWIPE_LIMIT,
  SWIPE_MS,
} from "./round";

const LONG = FOUND_MS + JUNK_MS + SWIPE_MS + 1;

/** 손이 풀릴 때까지 기다려 다음 짝을 든다 */
function wait(round: Round, clock: { now: number }): Hunt {
  clock.now += LONG;
  round.settle(clock.now);
  if (!round.hunt) throw new Error("찾을 짝이 없다");
  return round.hunt;
}

/** 진짜를 한 번 찾는다 */
function findOne(round: Round, clock: { now: number }): RoundEvent[] {
  const hunt = round.hunt ?? wait(round, clock),
    events = round.tap(hunt.home, clock.now);
  if (!round.isCleared) wait(round, clock);
  return events;
}

/** 가짜 하나를 뒤진다(가짜가 있는 판에서) */
function fumbleOne(round: Round, clock: { now: number }): RoundEvent[] {
  const hunt = round.hunt ?? wait(round, clock),
    fake = hunt.toes.find((toe) => toe.nook !== hunt.home);
  if (!fake) throw new Error("가짜가 없는 판");
  const events = round.tap(fake.nook, clock.now);
  wait(round, clock);
  return events;
}

function fresh(seed = 7) {
  return { round: new Round(seeded(seed)), clock: { now: 1000 } };
}

describe("round — 숨기기", () => {
  it("첫 두 켤레 → 발끝이 진짜 하나뿐이다(틀릴 수 없다)", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { round, clock } = fresh(seed);
      for (let turn = 0; turn < 2; turn += 1) {
        const hunt = round.hunt ?? wait(round, clock);
        expect(hunt.toes).toEqual([{ nook: hunt.home, kind: hunt.kind }]);
        expect(hunt.home).not.toBe("cat");
        findOne(round, clock);
      }
    }
  });

  it("가짜 발끝 → 내 짝과 무늬가 다르고, 서로도 다르고, 한 곳에 하나씩이다", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { round, clock } = fresh(seed);
      while (!round.isCleared) {
        const hunt = round.hunt ?? wait(round, clock),
          fakes = hunt.toes.filter((toe) => toe.nook !== hunt.home || hunt.isBitten),
          kinds = new Set(hunt.toes.map((toe) => toe.kind)),
          nooks = new Set(hunt.toes.map((toe) => toe.nook));
        expect(fakes.every((toe) => toe.kind !== hunt.kind)).toBe(true);
        expect(kinds.size).toBe(hunt.toes.length);
        expect(nooks.size).toBe(hunt.toes.length);
        findOne(round, clock);
      }
    }
  });

  it("가짜는 많아야 셋이다: 셋째부터 하나, 다섯째부터 둘", () => {
    const { round, clock } = fresh();
    const fakes: number[] = [];
    while (!round.isCleared) {
      const hunt = round.hunt ?? wait(round, clock);
      fakes.push(hunt.toes.filter((toe) => toe.kind !== hunt.kind).length);
      findOne(round, clock);
    }
    expect(fakes).toEqual([0, 0, 1, 1, 2, 2, 2, 2, 3, 2, 3, 2]);
  });

  it("일곱째와 열째 → 고양이가 진짜를 물고 버틴다: 발끝은 가짜뿐이고 고양이에게서 뽑아야 찾는다", () => {
    const { round, clock } = fresh();
    for (let turn = 0; turn < 6; turn += 1) findOne(round, clock);
    const hunt = round.hunt ?? wait(round, clock);
    expect(hunt.home).toBe("cat");
    expect(hunt.isBitten).toBe(true);
    expect(hunt.toes.some((toe) => toe.nook === "cat" || toe.kind === hunt.kind)).toBe(false);
    expect(round.tap("cat", clock.now)[0].type).toBe("found");
    wait(round, clock);
    findOne(round, clock);
    findOne(round, clock);
    const second = round.hunt ?? wait(round, clock);
    expect(second.isBitten).toBe(true);
    expect(second.beat.slackMs).toBeLessThan(hunt.beat.slackMs);
  });

  it("마지막 한 짝 → 내 발에 신겨 있다", () => {
    const { round, clock } = fresh();
    for (let turn = 0; turn < GOAL - 1; turn += 1) findOne(round, clock);
    const hunt = round.hunt ?? wait(round, clock);
    expect(hunt.home).toBe("foot");
    expect(hunt.toes.every((toe) => toe.kind !== hunt.kind)).toBe(true);
    const events = round.tap("foot", clock.now);
    expect(events.map((each) => each.type)).toEqual(["found", "clear"]);
    expect(round.isCleared).toBe(true);
  });

  it("닮은 짝이 있는 무늬 → 그 닮은 무늬가 가짜로 섞인다", () => {
    const { round, clock } = fresh();
    let seen = 0;
    while (!round.isCleared) {
      const hunt = round.hunt ?? wait(round, clock),
        twin = TWINS[hunt.kind];
      if (twin) {
        seen += 1;
        expect(hunt.toes.some((toe) => toe.kind === twin)).toBe(true);
      }
      findOne(round, clock);
    }
    expect(seen).toBe(2);
  });

  it("같은 씨앗 → 같은 판", () => {
    const a = new Round(seeded(42)),
      b = new Round(seeded(42));
    expect(a.hunt).toEqual(b.hunt);
  });
});

describe("round — 누르기", () => {
  it("진짜를 누름 → 서랍에 한 켤레가 들고, 몸짓 동안 손이 묶였다가 다음 짝을 든다", () => {
    const { round, clock } = fresh();
    const hunt = round.hunt as Hunt,
      events = round.tap(hunt.home, clock.now);
    expect(events).toEqual([{ type: "found", place: hunt.home, kind: hunt.kind, slot: 0 }]);
    expect(round.count).toBe(1);
    expect(round.tap("basket", clock.now + 10)).toEqual([{ type: "blocked" }]);
    expect(round.settle(clock.now + FOUND_MS - 1)).toEqual([]);
    const opened = round.settle(clock.now + FOUND_MS);
    expect(opened[0].type).toBe("hunt");
    expect(round.hunt?.kind).not.toBe(hunt.kind);
  });

  it("발끝이 없는 곳을 누름 → 아무 일도 없다(벌도 없다)", () => {
    const { round, clock } = fresh();
    const hunt = round.hunt as Hunt,
      empty = NOOKS.find((nook) => nook !== hunt.home) as Place;
    expect(round.tap(empty, clock.now)).toEqual([{ type: "nothing", place: empty }]);
    expect(round.tap("foot", clock.now)).toEqual([{ type: "nothing", place: "foot" }]);
    expect(round.strikes).toBe(0);
    expect(round.isBlocked(clock.now)).toBe(false);
  });

  it("가짜를 뒤짐 → 손이 더 오래 묶이고, 같은 무늬를 다른 곳에서 다시 찾는다", () => {
    const { round, clock } = fresh();
    findOne(round, clock);
    findOne(round, clock);
    const hunt = round.hunt as Hunt,
      fake = hunt.toes.find((toe) => toe.nook !== hunt.home);
    const events = round.tap(fake?.nook as Place, clock.now);
    expect(events).toEqual([{ type: "junk", nook: fake?.nook, kind: fake?.kind, strikes: 1 }]);
    expect(round.count).toBe(2);
    expect(round.isBlocked(clock.now + JUNK_MS - 1)).toBe(true);
    round.settle(clock.now + JUNK_MS);
    expect(round.hunt?.kind).toBe(hunt.kind);
    expect(round.hunt?.home).not.toBe(hunt.home);
  });

  it("가짜를 여덟 번 뒤짐 → 고양이는 한 판에 두 켤레까지만 꺼내 간다(그 뒤로는 세지 않는다)", () => {
    const { round, clock } = fresh();
    for (let turn = 0; turn < 5; turn += 1) findOne(round, clock);
    const swipes: number[] = [];
    for (let turn = 0; turn < 8; turn += 1) {
      const events = fumbleOne(round, clock);
      swipes.push(events.filter((event) => event.type === "swipe").length);
    }
    expect(swipes).toEqual([0, 1, 0, 1, 0, 0, 0, 0]);
    expect(round.swipeCount).toBe(SWIPE_LIMIT);
    expect(round.count).toBe(3);
    expect(round.strikes).toBe(0);
    expect(round.missCount).toBe(8);
  });

  it("가짜를 두 번 뒤짐 → 고양이가 마지막 켤레를 꺼내고, 그 무늬는 나중에 다시 찾는다", () => {
    const { round, clock } = fresh();
    for (let turn = 0; turn < 3; turn += 1) findOne(round, clock);
    const top = round.drawer[2];
    fumbleOne(round, clock);
    const events = fumbleOne(round, clock);
    expect(events[1]).toEqual({ type: "swipe", kind: top, slot: 2 });
    expect(round.count).toBe(2);
    expect(round.strikes).toBe(0);
    expect(round.swipeCount).toBe(1);
    expect(round.missCount).toBe(CAT_LIMIT);
    const found: string[] = [];
    while (!round.isCleared) {
      found.push((round.hunt ?? wait(round, clock)).kind);
      findOne(round, clock);
    }
    expect(found.at(-1)).toBe(top);
    expect(round.count).toBe(GOAL);
  });

  it("깬 뒤에 누름 → 아무 일도 없다", () => {
    const { round, clock } = fresh();
    while (!round.isCleared) findOne(round, clock);
    expect(round.tap("foot", clock.now + LONG)).toEqual([]);
    expect(round.isBlocked(clock.now + LONG)).toBe(false);
  });
});

describe("round — 꼼수", () => {
  it("가만히 둠 → 한 켤레도 들지 않는다", () => {
    const { round, clock } = fresh();
    for (let step = 0; step < 200; step += 1) {
      clock.now += 1000;
      round.settle(clock.now);
    }
    expect(round.count).toBe(0);
  });

  it("줄다리기에서 놓침 → 휘청이는 동안 손이 묶이고, 찾던 짝은 그대로다", () => {
    const { round, clock } = fresh();
    const hunt = round.hunt;
    expect(round.slip(clock.now)).toEqual([{ type: "slip" }]);
    expect(round.isBlocked(clock.now + SLIP_MS - 1)).toBe(true);
    expect(round.isBlocked(clock.now + SLIP_MS)).toBe(false);
    expect(round.hunt).toBe(hunt);
    expect(round.slipCount).toBe(1);
  });

  it("진짜 짝의 박자 → 처음 둘은 버팀이 없고 마지막(내 발)이 가장 많이 버틴다", () => {
    const { round, clock } = fresh();
    const holds: number[] = [];
    while (!round.isCleared) {
      holds.push((round.hunt ?? wait(round, clock)).beat.holds.length);
      findOne(round, clock);
    }
    expect(holds.slice(0, 2)).toEqual([0, 0]);
    expect(holds[GOAL - 1]).toBe(Math.max(...holds));
  });

  it("넷에 하나쯤 틀리는 서툰 손 → 깬다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { round, clock } = fresh(seed);
      const dice = seeded(seed + 500);
      for (let turn = 0; turn < 40 && !round.isCleared; turn += 1) {
        const hunt = round.hunt ?? wait(round, clock),
          hasFake = hunt.toes.some((toe) => toe.nook !== hunt.home);
        if (hasFake && dice() < 0.25) fumbleOne(round, clock);
        else findOne(round, clock);
      }
      expect(round.isCleared).toBe(true);
    }
  });
});

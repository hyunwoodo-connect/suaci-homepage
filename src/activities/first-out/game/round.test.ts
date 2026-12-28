import { describe, expect, it } from "vitest";

import { dealWeek } from "./deal";
import { advise } from "./hands";
import { Round } from "./round";
import { DAYS, FLOP_MS } from "./rules";

/** 씨앗으로 만드는 난수(판을 되풀이해 볼 수 있다) */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

type Hand = (round: Round, now: number) => void;

/** 잘하는 손: 보고 0.2초쯤 뒤에, 거의 맞는 세기로 */
function expert(random: () => number): Hand {
  return skilled(random, { react: 200, wobble: 0.04, late: 0 });
}

/** 서툰 손: 한 박자 늦고, 세기가 들쭉날쭉하다 */
function clumsy(random: () => number): Hand {
  return skilled(random, { react: 650, wobble: 0.25, late: 320 });
}

function skilled(random: () => number, how: { react: number; wobble: number; late: number }): Hand {
  let readyAt: number | null = null;
  return (round, now) => {
    const advice = advise(round, now);
    if (advice.do === "wait") {
      readyAt = null;
      return;
    }
    const wait = advice.do === "tap" ? how.late * random() : how.react;
    readyAt ??= now + wait;
    if (now < readyAt) return;
    readyAt = null;
    if (advice.do === "tap") round.tap(now);
    else round.swipe(advice.power * (1 + (random() * 2 - 1) * how.wobble), now);
  };
}

/** 마구 쓰는 손: 보지 않고 쉬지 않고 쓸고 누른다 */
function mash(random: () => number, weakest: number, taps: number): Hand {
  let nextAt = 0;
  return (round, now) => {
    if (now < nextAt) return;
    nextAt = now + 140;
    if (random() < taps) round.tap(now);
    else round.swipe(weakest + (1 - weakest) * random(), now);
  };
}

function play(hand: Hand, seed: number, limit = 150_000) {
  const round = new Round(dealWeek(seeded(seed)));
  let now = 1000;
  while (now < limit && !round.isDone) {
    now += 16;
    round.tick(now);
    hand(round, now);
  }
  return { round, seconds: round.elapsed(now) / 1000 };
}

/** 닷새 동안 치우는 차의 수 */
const CAR_COUNT = DAYS.reduce((sum, day) => sum + day.cars.length, 0);

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

describe("round", () => {
  it("잘하는 손 → 어느 판이든 50~70초에 닷새를 다 치운다", () => {
    for (const seed of SEEDS) {
      const { round, seconds } = play(expert(seeded(seed + 100)), seed);
      expect(round.isCleared, `판 ${seed}`).toBe(true);
      expect(round.parked).toBe(CAR_COUNT);
      expect(seconds, `판 ${seed}`).toBeGreaterThan(45);
      expect(seconds, `판 ${seed}`).toBeLessThan(72);
    }
  });

  it("서툰 손 → 2분 안에 깨고, 잘하는 손보다 뚜렷이 느리다", () => {
    for (const seed of SEEDS) {
      const fast = play(expert(seeded(seed + 100)), seed).seconds,
        slow = play(clumsy(seeded(seed + 200)), seed);
      expect(slow.round.isCleared, `판 ${seed}`).toBe(true);
      expect(slow.seconds, `판 ${seed}`).toBeLessThan(120);
      expect(slow.seconds - fast, `판 ${seed}`).toBeGreaterThan(8);
    }
  });

  it("마구 쓸기(세게·섞어서·톡톡 섞어서·살살) → 2분 반이 지나도 못 깬다(40판을 4분씩 돌려 본 값: 가장 빨리 깬 판이 140초)", () => {
    for (const seed of SEEDS)
      for (const [weakest, taps] of [
        [0.5, 0],
        [0, 0],
        [0, 0.3],
        [0.03, 0.5],
      ]) {
        const hand = mash(seeded(seed + 300), weakest, taps),
          { round } = play(hand, seed);
        expect(round.isCleared, `판 ${seed} ${weakest} ${taps}`).toBe(false);
      }
  });

  it("살살만 쓸기 → 못 깬다", () => {
    for (const seed of SEEDS) {
      const { round } = play((r, now) => void r.swipe(0.05, now), seed);
      expect(round.isCleared).toBe(false);
    }
  });

  it("가만히 두기 → 시계도 안 가고 아무 차도 안 치워진다", () => {
    const { round, seconds } = play(() => {}, 1, 60_000);
    expect(round.parked).toBe(0);
    expect(seconds).toBe(0);
  });

  it("월요일 → 있는 힘껏 밀어도 턱에 걸려 선다(쿵이 없다)", () => {
    const round = new Round(dealWeek(seeded(3)));
    let now = 1000;
    while (round.dayAt === 0 && now < 60_000) {
      now += 16;
      round.tick(now);
      round.swipe(1, now);
    }
    expect(round.dayAt).toBe(1);
    expect(round.bumps).toBe(0);
  });

  it("화요일에 있는 힘껏 → 뒤차에 쿵, 엉덩방아로 손이 묶이고, 세 번이면 전화", () => {
    const round = new Round(dealWeek(seeded(3)));
    let now = 1000;
    while (round.calls === 0 && now < 90_000) {
      now += 16;
      round.tick(now);
      round.swipe(1, now);
    }
    expect(round.bumps).toBe(3);
    expect(round.isTied(now + FLOP_MS)).toBe(true);
    expect(round.isCalling(now + FLOP_MS)).toBe(false);
    expect(round.isCalling(now + FLOP_MS + 1000)).toBe(true);
    expect(round.swipe(1, now + FLOP_MS + 1000)).toBe("busy");
  });

  it("수요일 오르막 → 괴지 않으면 도로 굴러와 손에 받힌다, 빈 칸에서 괴면 주차", () => {
    const week = dealWeek(seeded(5)),
      round = new Round([week[2]]);
    let now = 1000;
    round.swipe(0.5, now);
    const from = round.car.s;
    let peak = from;
    while (round.mode !== "held" && now < 20_000) {
      now += 16;
      round.tick(now);
      peak = Math.max(peak, round.car.s);
    }
    expect(peak).toBeGreaterThan(from + 0.5);
    expect(round.mode).toBe("held");
    expect(round.car.s).toBeCloseTo(from, 1);
    expect(round.tap(now)).toBe("none");
  });

  it("금요일 → 굴러오는 차를 그냥 두면 받혀 엉덩방아, 마주 밀면 선다", () => {
    const week = dealWeek(seeded(5)),
      idle = new Round([week[4]]),
      catcher = new Round([week[4]]),
      hand = expert(seeded(9));
    let now = 1000;
    while (idle.parked < 1 && now < 30_000) {
      now += 16;
      idle.tick(now);
      hand(idle, now);
    }
    const kinds: string[] = [];
    for (let k = 0; k < 400; k += 1) {
      now += 16;
      idle.tick(now);
      for (const event of idle.drain()) kinds.push(event.type);
    }
    expect(kinds).toContain("runaway");
    expect(kinds).toContain("hit");
    const caught = play2(catcher, expert(seeded(9)));
    expect(caught).toContain("caught");
  });

  it("탭을 벗어났다 돌아와도 → 시계는 벽시계로 흐른다", () => {
    const round = new Round(dealWeek(seeded(1)));
    round.swipe(0.3, 1000);
    round.tick(61_000);
    expect(round.elapsed(61_000)).toBe(60_000);
  });

  it("날마다 치울 차의 수는 정해져 있다", () => {
    const week = dealWeek(seeded(7));
    expect(week.map((shift) => shift.jobs.length)).toEqual(DAYS.map((day) => day.cars.length));
  });
});

function play2(round: Round, hand: Hand): string[] {
  const kinds: string[] = [];
  let now = 1000;
  while (!round.isDone && now < 60_000) {
    now += 16;
    round.tick(now);
    hand(round, now);
    for (const event of round.drain()) kinds.push(event.type);
  }
  return kinds;
}

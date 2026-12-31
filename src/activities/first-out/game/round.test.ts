import { describe, expect, it } from "vitest";

import { dealWeek } from "./deal";
import type { Advice, Eye } from "./hands";
import { advise } from "./hands";
import { Round } from "./round";
import { BUMPS_TO_CALL, CAR_COUNT, FLOP_MS, GATE_MS } from "./rules";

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

/** 손가락이 움직이는 한 박자(ms) — 화면의 한 프레임 */
const FRAME = 16;

/** 손의 솜씨: 무엇을 보나 · 보고 움직이기까지(ms) · 미는 빠르기의 들쭉날쭉 · 미는 세기(있는 힘의 몇 배) */
interface Skill {
  eye: Eye;
  react: number;
  wobble: number;
  pace: number;
}
const EXPERT: Skill = { eye: "know", react: 110, wobble: 0.04, pace: 1 },
  CLUMSY: Skill = { eye: "fling", react: 380, wobble: 0.25, pace: 0.56 },
  WATCHER: Skill = { eye: "watch", react: 220, wobble: 0.1, pace: 0.55 };

type Hand = (round: Round, now: number) => void;

function kindOf(advice: Advice): string {
  return advice.do === "drag" ? `drag${Math.sign(advice.speed)}` : advice.do;
}

/** 판을 읽고 미는 손: 할 일이 바뀌면 react 만큼 늦게 따라 한다 */
function skilled(random: () => number, skill: Skill): Hand {
  let doing = "lift",
    next = "lift",
    switchAt = 0,
    zeal = skill.pace,
    pace = 0;
  return (round, now) => {
    const wanted = advise(round, now, skill.eye, zeal),
      kind = kindOf(wanted);
    if (kind !== next) {
      next = kind;
      switchAt = now + skill.react;
    }
    if (kind === next && now >= switchAt && doing !== kind) {
      doing = kind;
      zeal = skill.pace * (1 + (random() - 0.5) * 2 * skill.wobble);
      if (kind === "tap") {
        round.release(now);
        round.tap(now);
        doing = "lift";
        next = "lift";
        return;
      }
      if (kind === "lift") round.release(now);
      else if (!round.isDown) round.grab(now);
    }
    if (doing === kind && wanted.do === "drag") {
      pace = wanted.speed;
      round.drag((pace * FRAME) / 1000, now);
      // 늦는 동안에는 하던 대로 끈다(보고도 손이 바로 멈추지 않는다)
    } else if (round.isDown && doing.startsWith("drag")) round.drag((pace * FRAME) / 1000, now);
    else if (round.isDown) round.drag(0, now);
  };
}

/** 보지 않고 마구 끄는 손: 아무 때나, 아무 빠르기로, 좌우로, 톡톡 섞어서 */
function masher(random: () => number, bias: number): Hand {
  let until = 0,
    speed = 0;
  return (round, now) => {
    if (now >= until) {
      const roll = random();
      until = now + 90 + random() * 420;
      round.release(now);
      if (roll < 0.12) round.tap(now);
      speed = 0;
      if (roll >= 0.2) speed = roll < 0.2 + bias ? 2 + random() * 24 : -(2 + random() * 12);
      if (speed !== 0) round.grab(now);
    }
    if (speed !== 0) round.drag((speed * FRAME) / 1000, now);
  };
}

function play(seed: number, hand: (random: () => number) => Hand, limitMs: number) {
  const random = seeded(seed),
    week = dealWeek(random),
    round = new Round(week),
    act = hand(random);
  let now = 1000;
  const end = now + limitMs + 40_000;
  while (!round.isCleared && now < end && round.elapsed(now) < limitMs) {
    now += FRAME;
    round.tick(now);
    act(round, now);
  }
  return { round, seconds: round.elapsed(now) / 1000 };
}

/** 그 날의 그 차까지 잘하는 손으로 밀어 둔 판 */
function upTo(dayAt: number, jobAt = 0, seed = 5) {
  const random = seeded(seed),
    week = dealWeek(random),
    round = new Round(week),
    act = skilled(random, EXPERT);
  let now = 1000;
  const isBefore = () => round.dayAt < dayAt || round.jobAt < jobAt || round.isScooting || round.isLeaving; // prettier-ignore
  while (isBefore() && now < 300_000) {
    now += FRAME;
    round.tick(now);
    act(round, now);
  }
  round.release(now);
  round.drain();
  return { round, now };
}

/** 그 씨앗의 판에서 그 일이 있는 날 */
function dayWith(what: "low" | "runaway", seed = 5): number {
  const week = dealWeek(seeded(seed));
  return week.findIndex(({ jobs }) =>
    what === "low" ? jobs[0].stop === "low" : jobs.some((job) => job.isRunaway),
  );
}

/** 그 빠르기로 ms 동안 끌고 뗀 뒤 차가 설 때까지 기다린다 */
function pushFor(round: Round, from: number, speed: number, ms: number): number {
  let now = from;
  round.grab(now);
  for (const end = now + ms; now < end;) {
    now += FRAME;
    round.drag((speed * FRAME) / 1000, now);
  }
  round.release(now);
  for (const end = now + 6000; now < end && (round.mode === "roll" || round.isScooting);) {
    now += FRAME;
    round.tick(now);
  }
  return now;
}

/** ms 동안 손을 놓고 기다린다 */
function wait(round: Round, from: number, ms: number): number {
  let now = from;
  for (const end = from + ms; now < end;) {
    now += FRAME;
    round.tick(now);
  }
  return now;
}

/** 쿵 할 때까지 있는 힘껏 밀고 손을 뗀다 */
function ram(round: Round, from: number): number {
  const before = round.bumps;
  let now = from;
  round.grab(now);
  while (round.bumps === before && now < from + 8000) {
    now += FRAME;
    round.drag((40 * FRAME) / 1000, now);
  }
  round.release(now);
  return now;
}

const SEEDS = Array.from({ length: 12 }, (_, at) => at + 1);

describe("round", () => {
  it("잘하는 손(빠르기를 맞춰 한 번에 밀어 세운다) → 어느 판이든 쿵 없이 38~46초", () => {
    for (const seed of SEEDS) {
      const { round, seconds } = play(seed, (random) => skilled(random, EXPERT), 150_000);
      expect(round.isCleared).toBe(true);
      expect(round.bumps).toBe(0);
      expect(seconds).toBeGreaterThan(38);
      expect(seconds).toBeLessThan(46);
    }
  });

  it("서툰 손(힘껏 밀다 늦게 놓는다) → 2분 안에 깨지만 잘하는 손보다 20초 넘게 늦고, 평균은 65~90초", () => {
    let total = 0;
    for (const seed of SEEDS) {
      const clumsy = play(seed, (random) => skilled(random, CLUMSY), 150_000),
        expert = play(seed, (random) => skilled(random, EXPERT), 150_000);
      expect(clumsy.round.isCleared).toBe(true);
      expect(clumsy.seconds).toBeLessThan(120);
      expect(clumsy.seconds).toBeGreaterThan(expert.seconds + 20);
      total += clumsy.seconds;
    }
    const mean = total / SEEDS.length;
    expect(mean).toBeGreaterThan(65);
    expect(mean).toBeLessThan(90);
  });

  it("화면의 표시만 보고 놓는 손 → 2분 안에 깨지만, 표시가 옅어지는 날부터 잘하는 손보다 늦다", () => {
    for (const seed of SEEDS) {
      const watcher = play(seed, (random) => skilled(random, WATCHER), 150_000),
        expert = play(seed, (random) => skilled(random, EXPERT), 150_000);
      expect(watcher.round.isCleared).toBe(true);
      expect(watcher.seconds).toBeLessThan(120);
      expect(watcher.seconds).toBeGreaterThan(expert.seconds + 4);
    }
  });

  it("마구 끌기(오른쪽으로만·좌우 섞어서·톡톡 섞어서) 300판 → 2분 반이 지나도 한 판도 못 깬다", () => {
    let cleared = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const bias = [0.8, 0.55, 0.4][seed % 3],
        { round } = play(seed, (random) => masher(random, bias), 150_000);
      if (round.isCleared) cleared += 1;
    }
    expect(cleared).toBe(0);
  });

  it("가만히 두기·누르고만 있기 → 시계도 안 가고 아무 차도 안 움직인다", () => {
    const week = dealWeek(seeded(3)),
      round = new Round(week),
      from = round.car.s;
    round.grab(1000);
    for (let now = 1000; now < 31_000; now += FRAME) round.drag(0, now);
    expect(round.car.s).toBe(from);
    expect(round.parked).toBe(0);
    expect(round.elapsed(31_000)).toBe(0);
  });

  it("끄는 동안 → 아바타가 차에 붙어 같이 가고, 떼면 더 굴러가다 선다", () => {
    const week = dealWeek(seeded(3)),
      round = new Round(week),
      from = round.car.s;
    round.grab(1000);
    let now = 1000;
    for (; now < 1300; now += FRAME) round.drag((3 * FRAME) / 1000, now);
    const pushed = round.car.s;
    expect(pushed).toBeGreaterThan(from + 0.4);
    expect(round.rear - round.heroAt).toBeLessThan(0.6);
    expect(round.flag).toBeGreaterThan(pushed);
    round.release(now);
    round.tick(now + 2000);
    expect(round.car.s).toBeGreaterThan(pushed + 0.3);
  });

  it("같은 손은 같은 거리 → 굴러가는 차를 다시 밀어도 빠르기가 더해지지 않는다", () => {
    const once = upTo(1, 1, 7),
      twice = upTo(1, 1, 7);
    let now = wait(once.round, once.now, 1500);
    once.round.grab(now);
    for (const end = now + 400; now < end; now += FRAME) once.round.drag((4 * FRAME) / 1000, now);
    now = wait(twice.round, twice.now, 1500);
    twice.round.grab(now);
    for (const end = now + 200; now < end; now += FRAME) twice.round.drag((4 * FRAME) / 1000, now);
    twice.round.release(now);
    twice.round.grab(now + FRAME);
    for (const end = now + 400; now < end; now += FRAME) twice.round.drag((4 * FRAME) / 1000, now);
    expect(twice.round.mode).toBe("push");
    expect(twice.round.car.v).toBeCloseTo(once.round.car.v, 1);
  });

  it("월요일 → 있는 힘껏 밀어도 턱에 걸려 선다(쿵이 없다)", () => {
    const week = dealWeek(seeded(2)),
      round = new Round(week);
    pushFor(round, 1000, 30, 1500);
    expect(round.bumps).toBe(0);
    expect(round.parked).toBe(1);
  });

  it("낮은 턱 → 살살 닿으면 걸려 서고, 세게 밀면 타고 넘어 쿵", () => {
    const low = dayWith("low"),
      soft = upTo(low),
      hard = upTo(low),
      before = soft.round.parked;
    let now = soft.now;
    for (let tries = 0; tries < 12 && soft.round.parked === before; tries += 1)
      now = pushFor(soft.round, now + 100, 2.5, 500);
    expect(soft.round.bumps).toBe(0);
    expect(soft.round.parked).toBe(before + 1);
    ram(hard.round, hard.now);
    expect(hard.round.bumps).toBe(1);
  });

  it("쿵 → 차는 칸을 조금 지난 자리에 서고, 휘청한 뒤 살살 당겨 넣으면 주차", () => {
    const { round, now } = upTo(1, 1);
    const after = ram(round, now),
      past = round.car.s - round.job.bay;
    expect(round.bumps).toBe(1);
    expect(past).toBeGreaterThan(round.job.half);
    expect(past).toBeLessThan(round.job.half + 1);
    expect(round.isTied(after)).toBe(true);
    const at = wait(round, after, FLOP_MS + 1200);
    pushFor(round, at, -4, 450);
    expect(round.parked).toBe(round.jobAt === 2 ? 4 : 3);
  });

  it("쿵 다섯 번 → 전화", () => {
    const { round, now } = upTo(1, 1);
    let at = now;
    for (let k = 0; k < BUMPS_TO_CALL; k += 1) {
      at = ram(round, at);
      at = wait(round, at, 3200);
      at = pushFor(round, at, -0.5, 300);
    }
    expect(round.calls).toBe(1);
  });

  it("오르막 → 놓으면 도로 굴러 내려오고, 칸에서 톡 괴면 고깔을 보여 준 뒤 주차", () => {
    const week = dealWeek(seeded(4)),
      hill = week.findIndex((shift) => shift.ground.slope > 0),
      { round, now } = upTo(hill, 0, 4),
      from = round.car.s;
    let at = now;
    round.grab(at);
    while (round.car.s < round.job.bay - 1) {
      at += FRAME;
      round.drag((5 * FRAME) / 1000, at);
    }
    for (let k = 0; k < 20; k += 1) {
      at += FRAME;
      round.drag(0, at);
    }
    const before = round.parked;
    expect(round.parked).toBe(before);
    round.release(at);
    at = wait(round, at, 6000);
    expect(round.car.s).toBeCloseTo(from, 1);
    round.grab(at);
    while (round.car.s < round.job.bay - 1) {
      at += FRAME;
      round.drag((5 * FRAME) / 1000, at);
    }
    for (let k = 0; k < 20; k += 1) {
      at += FRAME;
      round.drag(0, at);
    }
    round.release(at);
    expect(round.tap(at + 60)).toBe("chocked");
    expect(round.parked).toBe(before);
    wait(round, at, 900);
    expect(round.parked).toBe(before + 1);
  });

  it("굴러오는 차를 그냥 두면 받혀 휘청, 닿을 때 밀고 있으면 선다", () => {
    const day = dayWith("runaway"),
      idle = upTo(day, 1),
      ready = upTo(day, 1);
    wait(idle.round, idle.now, 5000);
    expect(idle.round.bumps).toBe(1);
    let now = ready.now;
    ready.round.grab(now);
    while (ready.round.mode === "warn" || ready.round.mode === "runaway") {
      now += FRAME;
      ready.round.drag((6 * FRAME) / 1000, now);
    }
    expect(ready.round.bumps).toBe(0);
    expect(ready.round.mode).toBe("push");
  });

  it("받혀서 뒤로 밀린 차 → 살짝 당겨도 제자리로 건너뛰지 않는다", () => {
    const day = dayWith("runaway"),
      { round, now } = upTo(day, 1);
    let at = wait(round, now, 5000);
    expect(round.bumps).toBe(1);
    const stood = round.car.s;
    expect(stood).toBeLessThan(round.job.from - 1);
    round.grab(at);
    for (let k = 0; k < 6; k += 1) {
      at += FRAME;
      round.drag(-0.01, at);
    }
    expect(round.car.s).toBeLessThanOrEqual(stood + 0.01);
  });

  it("금요일 마지막 차 → 차단기가 다 내려오면 전화를 받고 다시 열린다", () => {
    const { round, now } = upTo(4, 2);
    expect(round.gateLeft(now)).toBeGreaterThan(0.5);
    const later = wait(round, now, GATE_MS + 3000);
    expect(round.calls).toBe(1);
    expect(round.gateLeft(later)).toBeGreaterThan(0);
  });

  it("탭을 벗어났다 돌아와도 → 시계는 벽시계로 흐른다", () => {
    const week = dealWeek(seeded(1)),
      round = new Round(week);
    round.grab(1000);
    round.drag(0.01, 1016);
    round.tick(61_016);
    expect(round.elapsed(61_016)).toBe(60_000);
  });

  it("날마다 치울 차의 수는 정해져 있다", () => {
    const week = dealWeek(seeded(9)),
      counts = week.map((shift) => shift.jobs.length);
    expect(counts).toEqual([2, 3, 3, 3, 3]);
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(CAR_COUNT);
  });
});

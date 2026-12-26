import { describe, expect, it } from "vitest";

import { POP_POP_GOAL } from "../goal";
import { CAT_REACH } from "./cat";
import type { Round, RoundEvent } from "./round";
import { HOLD, keepGoing, lift, POP_GAP, startRound, step, touch, TURN } from "./round";
import type { Bubble, Spot } from "./sheets";
import { bubblesIn, COLS, SHEET_COUNT } from "./sheets";

const FRAME = 1 / 60;
const GOAL = POP_POP_GOAL.count;

/** dt 씩 seconds 동안 보내며 일어난 일을 모은다 */
function wait(round: Round, seconds: number, dt = FRAME): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) events.push(...step(round, dt));
  return events;
}

/** 손을 뗐다가 그 자리를 콕 누른다 */
function poke(round: Round, spot: Spot): RoundEvent[] {
  return [...lift(round), ...touch(round, spot)];
}

/** n 번째 판까지 넘긴다(앞 판들은 방울을 직접 터뜨린 것으로 친다) */
function skipTo(round: Round, sheet: number) {
  while (round.sheet < sheet) {
    for (const bubble of round.bubbles) bubble.state = "flat";
    const last = round.bubbles[0];
    last.state = "down";
    round.queue = [last.id];
    round.left = 1;
    round.count += round.bubbles.length - 1;
    wait(round, TURN + 0.2);
  }
}

/** 고양이가 자리를 잡고 봐주는 시간도 지날 때까지 기다린다 */
function waitForNap(round: Round) {
  for (let i = 0; i < 600; i += 1) {
    const cat = round.prowler;
    if (cat && cat.mode === "nap" && cat.grace <= 0) return;
    step(round, FRAME);
  }
}

const isPop = (event: RoundEvent) => event.type === "pop";

/** 요령만 부리는 기계: 프레임마다 누를 수 있는 것을 전부 누르고, 테이프는 단숨에 뜯고, 큰 방울은 하나씩 꾹 누른다 */
function botSeconds(dt: number): { seconds: number; events: RoundEvent[] } {
  const round = startRound(GOAL, 7);
  const events: RoundEvent[] = [];
  let seconds = 0;
  while (round.mode !== "done" && seconds < 300) {
    if (round.mode === "play" && round.hold === null) {
      round.tapes.forEach((tape) => {
        if (tape.isOff || tape.pull >= 1) return;
        events.push(...poke(round, tape.tab), ...touch(round, tape.to));
      });
      for (const bubble of round.bubbles)
        if (bubble.state === "up" && !bubble.isBig) events.push(...poke(round, bubble));
      const big = round.bubbles.find((bubble) => bubble.state === "up" && bubble.isBig);
      if (big) events.push(...poke(round, big));
    }
    events.push(...step(round, dt));
    seconds += dt;
  }
  return { seconds, events };
}

/** 사람 모형: 손가락이 speed(칸/초)로 가까운 방울을 찾아다닌다. think: 새 판을 보고 멈칫하는 시간, slip: 고양이를 못 보고 그어 버릴 확률 */
interface Player {
  speed: number;
  think: number;
  slip: number;
}

function humanSeconds(player: Player, seed: number): { seconds: number; scolds: number } {
  const round = startRound(GOAL, seed);
  let noise = seed;
  const chance = () => {
    noise = (noise * 9301 + 49297) % 233280;
    return noise / 233280;
  };
  const finger: Spot = { u: 3, v: 7 };
  let seconds = 0,
    pause = 0,
    target: Bubble | null = null,
    isCareless = false;
  const moveTo = (to: Spot, dt: number): boolean => {
    const far = Math.hypot(to.u - finger.u, to.v - finger.v),
      reach = player.speed * dt;
    if (far <= reach) {
      finger.u = to.u;
      finger.v = to.v;
      return true;
    }
    finger.u += ((to.u - finger.u) / far) * reach;
    finger.v += ((to.v - finger.v) / far) * reach;
    return false;
  };
  while (round.mode !== "done" && seconds < 400) {
    const events = step(round, FRAME);
    seconds += FRAME;
    if (events.some((event) => event.type === "sheet")) pause = TURN / 2 + player.think;
    if (round.isShooed) {
      lift(round);
      pause = 0.6;
    }
    pause -= FRAME;
    if (pause > 0 || round.mode !== "play") continue;
    const cat = round.prowler,
      isNapping = cat !== null && cat.mode === "nap";
    const isUnderCat = (spot: Spot) =>
      isNapping && Math.hypot(spot.u - cat.u, spot.v - cat.v) < CAT_REACH + 0.35;
    if (round.grab !== null) {
      const tape = round.tapes[round.grab];
      moveTo(tape.to, FRAME);
      touch(round, finger);
      continue;
    }
    if (!target || target.state !== "up" || isUnderCat(target)) {
      const open = round.bubbles.filter((bubble) => bubble.state === "up" && !isUnderCat(bubble));
      open.sort(
        (a, b) =>
          Math.hypot(a.u - finger.u, a.v - finger.v) - Math.hypot(b.u - finger.u, b.v - finger.v),
      );
      target = open[0] ?? null;
      isCareless = chance() < player.slip;
      if (!target) {
        lift(round);
        continue;
      }
    }
    const tape = target.tape === null ? null : round.tapes[target.tape];
    const goal: Spot = tape && !tape.isOff && tape.pull < 1 ? tape.tab : target;
    moveTo(goal, FRAME);
    // 조심하는 사람은 고양이 위에서는 손을 뗀다
    if (isUnderCat(finger) && !isCareless) lift(round);
    else touch(round, finger);
  }
  return { seconds, scolds: round.scolds };
}

describe("round", () => {
  it("준비한 판: 일곱 장으로는 모자라고 여덟 장째에서 목표가 찬다", () => {
    expect(bubblesIn(SHEET_COUNT - 1)).toBeLessThan(GOAL - 10);
    expect(bubblesIn(SHEET_COUNT)).toBeGreaterThan(GOAL + 10);
  });

  it("첫 손길 → 시계가 한 번 켜지고, 닿은 방울은 바로 눌려 다음 프레임에 터진다", () => {
    const round = startRound(GOAL, 1);
    const first = touch(round, { u: 0.5, v: 0.5 });
    expect(first.map((event) => event.type)).toEqual(["start", "press"]);
    expect(round.bubbles[0].state).toBe("down");
    const popped = step(round, FRAME);
    expect(popped).toEqual([{ type: "pop", id: 0, chain: 1, isBig: false, isBonus: false }]);
    expect(round.count).toBe(1);
    expect(touch(round, { u: 1.5, v: 0.5 }).some((event) => event.type === "start")).toBe(false);
  });

  it("한 줄을 단숨에 그어도 건너뛰는 방울이 없다", () => {
    const round = startRound(GOAL, 1);
    touch(round, { u: 0.1, v: 3.5 });
    touch(round, { u: COLS - 0.1, v: 3.5 });
    expect(round.queue).toHaveLength(COLS);
  });

  it("아무리 빨리 문질러도 방울은 POP_GAP 마다 하나씩만 터진다(프레임이 느려도 같다)", () => {
    for (const dt of [FRAME, 0.05]) {
      const round = startRound(GOAL, 1);
      for (const bubble of round.bubbles) poke(round, bubble);
      const pops = wait(round, 2, dt).filter(isPop).length;
      expect(pops).toBeGreaterThanOrEqual(24);
      expect(pops).toBeLessThanOrEqual(2 / POP_GAP + 1);
    }
  });

  it("판을 다 터뜨리면 넘어간다 — 넘기는 동안의 손길은 먹지 않고, 새 판이 깔리면 이어진다", () => {
    const round = startRound(GOAL, 1);
    for (const bubble of round.bubbles) poke(round, bubble);
    const events = wait(round, 48 * POP_GAP + 0.1);
    expect(events.filter((event) => event.type === "done")).toHaveLength(1);
    expect(round.mode).toBe("turn");
    expect(touch(round, { u: 1.5, v: 1.5 })).toEqual([]);
    const after = wait(round, TURN);
    expect(after.filter((event) => event.type === "sheet")).toHaveLength(1);
    expect(round.sheet).toBe(1);
    expect(round.mode).toBe("play");
    expect(touch(round, { u: 0.5, v: 0.5 }).map((event) => event.type)).toEqual(["press"]);
  });

  it("큰 방울: 꾹 누르고 있으면 터진다. 일찍 떼면 도로 부풀지만 누른 만큼은 잠깐 남는다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 1);
    const big = round.bubbles.find((bubble) => bubble.isBig);
    if (!big) throw new Error("큰 방울이 없다");
    poke(round, big);
    wait(round, HOLD / 2);
    expect(lift(round)).toEqual([{ type: "release", id: big.id }]);
    expect(big.state).toBe("up");
    expect(big.held).toBeGreaterThan(HOLD / 2);
    wait(round, 15);
    expect(big.held).toBe(0);
    poke(round, big);
    const events = wait(round, HOLD + 0.1);
    expect(events.filter(isPop)).toEqual([
      { type: "pop", id: big.id, chain: 1, isBig: true, isBonus: false },
    ]);
  });

  it("큰 방울: 한 번 스치면 안 터지지만, 문지르며 서너 번 지나가면 터진다(네 칸의 모서리도 누른 것이다)", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 1);
    const big = round.bubbles.find((bubble) => bubble.isBig);
    if (!big) throw new Error("큰 방울이 없다");
    const corner = { u: big.u - 0.9, v: big.v - 0.9 },
      outside = { u: big.u - 0.9, v: -3 };
    let passes = 0;
    while (big.state === "up" && passes < 9) {
      touch(round, outside);
      touch(round, corner);
      wait(round, 0.05);
      touch(round, outside);
      wait(round, 0.25);
      passes += 1;
      if (passes === 1) expect(big.state).toBe("up");
    }
    expect(big.state).not.toBe("up");
    expect(passes).toBeGreaterThanOrEqual(2);
    expect(passes).toBeLessThanOrEqual(4);
  });

  it("이어 터뜨린 수는 판을 넘기면 다시 센다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 1);
    poke(round, { u: 0.5, v: 0.5 });
    const events = wait(round, 0.2);
    expect(events.filter(isPop)[0]).toMatchObject({ chain: 1 });
  });

  it("테이프: 밑의 방울은 안 눌린다. 끝을 잡고 끝까지 당기면 뜯기고, 조금 당기다 놓으면 도로 붙는다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 2);
    const [tape] = round.tapes;
    const under = round.bubbles.find((bubble) => bubble.tape === 0 && bubble.along > 0.5);
    if (!under) throw new Error("테이프 밑에 방울이 없다");
    poke(round, { u: -1, v: -1 });
    expect(poke(round, under)).toEqual([{ type: "stuck", tape: 0 }]);
    expect(poke(round, tape.tab)).toEqual([{ type: "grab", tape: 0 }]);
    touch(round, { u: tape.tab.u + 1.5, v: tape.tab.v });
    wait(round, 0.2);
    expect(lift(round)).toEqual([{ type: "restick", tape: 0 }]);
    expect(tape.peel).toBe(0);
    poke(round, tape.tab);
    touch(round, tape.to);
    const events = wait(round, 0.4);
    expect(events.filter((event) => event.type === "ripped")).toHaveLength(1);
    expect(poke(round, under).map((event) => event.type)).toEqual(["press"]);
  });

  it("테이프: 밑을 끌어서 한 번 훑는 것은 한 번 문지른 것이다 — 그걸로는 안 떨어진다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 2);
    const [tape] = round.tapes;
    const under = round.bubbles.filter((bubble) => bubble.tape === 0 && bubble.along > 0.4),
      [first] = under,
      last = under[under.length - 1];
    poke(round, first);
    touch(round, last);
    touch(round, first);
    lift(round);
    wait(round, 1);
    expect(tape.wear).toBe(1);
    expect(tape.isOff).toBe(false);
  });

  it("테이프: 끝을 안 잡아도 밑을 여덟 번 문지르면 들떠서 떨어진다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 2);
    const under = round.bubbles.filter((bubble) => bubble.tape === 0 && bubble.along > 0.4);
    let ripped = 0;
    for (let rub = 0; rub < 7; rub += 1) {
      // 쉬지 않고 연달아 문지른 것은 한 번으로 친다
      poke(round, under[rub % under.length]);
      poke(round, under[0]);
      wait(round, 0.55);
    }
    expect(round.tapes[0].pull).toBe(0);
    poke(round, under[0]);
    lift(round);
    for (const event of wait(round, 1)) if (event.type === "ripped") ripped += 1;
    expect(ripped).toBe(1);
    expect(round.tapes[0].isOff).toBe(true);
  });

  it("가만히 대고 있는 손가락도 누르는 것이다: 혼난 손이 풀리면 그 밑의 방울이 다시 눌린다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 3);
    const cat = round.prowler;
    if (!cat) throw new Error("고양이가 없다");
    for (const bubble of round.bubbles) if (bubble.v < 3) poke(round, bubble);
    lift(round);
    waitForNap(round);
    wait(round, 1);
    const scolded = poke(round, cat).find((event) => event.type === "scold");
    if (scolded?.type !== "scold") throw new Error("안 혼났다");
    const [puffed] = scolded.lost;
    // 도로 부푼 방울 위에 손을 대고 가만히 있는다(혼난 직후라 처음에는 안 먹는다)
    touch(round, round.bubbles[puffed]);
    expect(round.bubbles[puffed].state).toBe("up");
    wait(round, 1.2);
    expect(round.bubbles[puffed].state).toBe("flat");
  });

  it("막 누운 고양이 밑에 댄 채 가만히 있어도 → 고양이가 떠나면 그 밑의 방울이 눌린다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 3);
    const cat = round.prowler;
    if (!cat) throw new Error("고양이가 없다");
    for (const bubble of round.bubbles) if (bubble.v < 3) poke(round, bubble);
    lift(round);
    for (let i = 0; i < 600 && cat.mode !== "nap"; i += 1) step(round, FRAME);
    expect(cat.grace).toBeGreaterThan(0);
    // 고양이를 작은 방울 바로 위에 눕힌다
    const under = round.bubbles.find((bubble) => !bubble.isBig && bubble.tape === null);
    if (!under) throw new Error("작은 방울이 없다");
    cat.u = under.u;
    cat.v = under.v;
    under.state = "up";
    touch(round, under);
    expect(under.state).toBe("up");
    round.prowler = null;
    wait(round, 0.5);
    expect(under.state).not.toBe("up");
  });

  it("테이프 위에 가만히 댄 손 → 닳지도, 거듭 걸리지도 않는다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 2);
    const under = round.bubbles.find((bubble) => bubble.tape === 0 && bubble.along > 0.4);
    if (!under) throw new Error("테이프가 없다");
    poke(round, under);
    const events = wait(round, 3);
    expect(events.filter((event) => event.type === "stuck")).toEqual([]);
    expect(round.tapes[0].wear).toBe(1);
  });

  it("고양이: 걸어올 때와 막 누웠을 때는 봐주고, 누워 있을 때 건드리면 곁의 방울이 도로 부푼다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 3);
    const walking = round.prowler;
    if (!walking) throw new Error("고양이가 없다");
    expect(walking.mode).toBe("walk");
    expect(poke(round, walking).some((event) => event.type === "scold")).toBe(false);
    lift(round);
    for (const bubble of round.bubbles) if (bubble.v < 3) poke(round, bubble);
    lift(round);
    waitForNap(round);
    wait(round, 2);
    const before = round.count,
      flat = round.bubbles.filter((bubble) => bubble.state === "flat").length;
    expect(flat).toBeGreaterThan(12);
    const events = poke(round, walking);
    const scold = events.find((event) => event.type === "scold");
    expect(scold?.type === "scold" && scold.lost).toHaveLength(12);
    expect(round.count).toBe(before - 12);
    expect(round.scolds).toBe(1);
    // 건드린 손가락은 뗄 때까지 먹지 않는다
    expect(touch(round, { u: 1.5, v: 7.5 })).toEqual([]);
    expect(poke(round, { u: 1.5, v: 7.5 }).map((event) => event.type)).toEqual(["press"]);
  });

  it("고양이를 건드렸는데 터뜨린 방울이 없다 → 수는 그대로", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 3);
    const before = round.count;
    waitForNap(round);
    for (const bubble of round.bubbles) if (bubble.state === "flat") bubble.state = "up";
    round.left = round.bubbles.length;
    const cat = round.prowler;
    if (!cat) throw new Error("고양이가 없다");
    const events = poke(round, cat);
    expect(events).toContainEqual({ type: "scold", lost: [] });
    expect(round.count).toBeLessThanOrEqual(before + round.bubbles.length);
  });

  it("남은 방울이 전부 고양이 밑이면 고양이가 바로 비켜 준다", () => {
    const round = startRound(GOAL, 1);
    skipTo(round, 5);
    waitForNap(round);
    const cat = round.prowler;
    if (!cat) throw new Error("고양이가 없다");
    for (const bubble of round.bubbles) {
      const isUnder = Math.hypot(bubble.u - cat.u, bubble.v - cat.v) < CAT_REACH;
      if (!isUnder) bubble.state = "flat";
    }
    const events = wait(round, 0.4);
    expect(events.some((event) => event.type === "prowl")).toBe(true);
  });

  it("요령만 부리는 기계도 30초 안에는 못 깬다. 깨는 순간은 한 번이고 그 뒤로는 벌도 판 넘기기도 없다", () => {
    for (const dt of [FRAME, 1 / 144, 0.05]) {
      const { seconds, events } = botSeconds(dt);
      expect(seconds).toBeGreaterThan(31);
      expect(seconds).toBeLessThan(40);
      const clearAt = events.findIndex((event) => event.type === "clear");
      expect(events.filter((event) => event.type === "clear")).toHaveLength(1);
      const after = events.slice(clearAt + 1).map((event) => event.type);
      expect(after.filter((type) => type === "scold" || type === "done")).toEqual([]);
    }
  });

  it("깬 뒤: 수는 목표에서 멈추고 남은 방울은 덤으로 다 터진다", () => {
    const round = startRound(GOAL, 3);
    skipTo(round, SHEET_COUNT - 1);
    for (const bubble of round.bubbles) if (!bubble.isBig) poke(round, bubble);
    const events = wait(round, 6);
    expect(round.mode).toBe("done");
    expect(round.count).toBe(GOAL);
    expect(round.left).toBe(0);
    const bonus = events.filter((event) => event.type === "pop" && event.isBonus);
    expect(bonus.length).toBeGreaterThan(5);
    expect(touch(round, { u: 1, v: 1 })).toEqual([]);
  });

  it("계속 놀기 → 목표 없이 판이 이어지고 다시 깨지지 않는다", () => {
    const round = startRound(GOAL, 3);
    skipTo(round, SHEET_COUNT - 1);
    for (const bubble of round.bubbles) if (!bubble.isBig) poke(round, bubble);
    wait(round, 6);
    keepGoing(round);
    const events = wait(round, TURN + 0.1);
    expect(round.goal).toBeNull();
    expect(round.sheet).toBe(SHEET_COUNT);
    expect(round.mode).toBe("play");
    for (const bubble of round.bubbles) if (!bubble.isBig) poke(round, bubble);
    events.push(...wait(round, 5));
    expect(events.some((event) => event.type === "clear")).toBe(false);
    expect(round.count).toBeGreaterThan(GOAL);
  });

  it("사람 모형: 보통은 55~100초, 잘하면 38~60초에 깬다. 덜렁대면 고양이한테 혼난다", () => {
    const report: string[] = [];
    for (const seed of [11, 23, 37]) {
      const usual = humanSeconds({ speed: 7, think: 0.6, slip: 0.25 }, seed),
        deft = humanSeconds({ speed: 14, think: 0.25, slip: 0 }, seed),
        clumsy = humanSeconds({ speed: 6, think: 0.8, slip: 1 }, seed);
      const line = [usual, deft, clumsy].map((run) => `${run.seconds.toFixed(1)}초(${run.scolds})`);
      report.push(line.join("/"));
      expect(usual.seconds).toBeGreaterThan(55);
      expect(usual.seconds).toBeLessThan(100);
      expect(deft.seconds).toBeGreaterThan(38);
      expect(deft.seconds).toBeLessThan(60);
      expect(clumsy.scolds).toBeGreaterThan(0);
      expect(clumsy.seconds).toBeLessThan(150);
    }
    console.info("pop-pop 사람 모형(보통/잘함/덜렁):", report.join(" "));
  });
});

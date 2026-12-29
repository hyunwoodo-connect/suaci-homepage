import { describe, expect, it } from "vitest";

import type { Hand, Round, RoundEvent, Spot } from "./rules";
import { begin, GOAL, HAND, newRound, REACH, spotOf, stepRound, WANTS } from "./rules";

const STEP = 1 / 60;

/** hand 로 seconds 초를 논다 */
function play(hand: (round: Round, time: number) => Hand, seconds: number) {
  const round = newRound(),
    events: RoundEvent[] = [];
  begin(round);
  for (let time = 0; time < seconds && round.phase !== "done"; time += STEP)
    events.push(...stepRound(round, STEP, hand(round, time)));
  return { round, events };
}

/** 원하는 물건을 가리켜 끝이 닿으면 떼는 손. sloppy: 겨눔이 빗나가는 정도(m), slow: 닿은 뒤 떼기까지(초) */
function aimingHand(sloppy: number, slow: number) {
  const spot: Spot = { x: 0, z: 0 };
  let held = 0,
    rest = 0,
    seed = 11;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 2 * sloppy;
  };
  let offX = 0,
    offZ = 0;
  return (round: Round): Hand => {
    spotOf(round.got, round.time, spot);
    if (round.lock > 0 || round.reel > 0 || round.rewrap > 0 || rest > 0) {
      rest = Math.max(0, rest - STEP);
      held = 0;
      offX = noise();
      offZ = noise();
      return { isDown: false, x: spot.x, z: spot.z };
    }
    const x = spot.x + offX,
      z = spot.z + offZ,
      gap = Math.hypot(round.tip.x - x, round.tip.z - z);
    if (gap < 0.02) held += STEP;
    if (held > slow) {
      rest = 0.1 + slow;
      return { isDown: false, x, z };
    }
    return { isDown: true, x, z };
  };
}

describe("이불 밖은 위험해", () => {
  it("가만히 둔다 → 아무것도 끌어오지 못한다", () => {
    const { round } = play(() => ({ isDown: false, x: 0, z: 1 }), 120);
    expect(round.got).toBe(0);
  });

  it("짧게 마구 누른다 → 하나도 못 끌어온다", () => {
    let seed = 3;
    const { round } = play((_, time) => {
      seed = (seed * 16807) % 2147483647;
      const x = (seed / 2147483647 - 0.5) * 3,
        z = 0.5 + ((seed >> 8) % 1000) / 400,
        isDown = Math.floor(time / 0.1) % 2 === 0;
      return { isDown, x, z };
    }, 180);
    expect(round.got).toBe(0);
  });

  it("누른 채 가만히 있는다 → 깨지 못한다", () => {
    const { round } = play(() => ({ isDown: true, x: 0.3, z: 2 }), 180);
    expect(round.phase).not.toBe("done");
    expect(round.got).toBe(0);
  });

  it("잘 겨누는 손 → 열두 개를 1분 안에 끌어온다", () => {
    const { round, events } = play(aimingHand(0, 0.05), 120);
    expect(round.phase).toBe("done");
    expect(round.time).toBeLessThan(60);
    expect(events.filter((e) => e.type === "got")).toHaveLength(GOAL);
  });

  it("서툰 손 → 헛집어 가면서도 2분 안에 끌어온다, 잘 겨누는 손보다 느리다", () => {
    const good = play(aimingHand(0, 0.05), 240).round,
      poor = play(aimingHand(0.16, 0.35), 240).round;
    console.log("times", good.time.toFixed(1), poor.time.toFixed(1), poor.misses, poor.pounces);
    expect(poor.phase).toBe("done");
    expect(poor.time).toBeLessThan(120);
    expect(good.time).toBeLessThan(poor.time - 5);
  });

  it("다른 물건을 집는다 → 세지 않고 집게가 잠깐 잠긴다", () => {
    const round = newRound();
    begin(round);
    const other = WANTS[1];
    const events: RoundEvent[] = [];
    for (let time = 0; time < 1.5; time += STEP)
      events.push(...stepRound(round, STEP, { isDown: true, x: other.x, z: other.z }));
    events.push(...stepRound(round, STEP, { isDown: false, x: other.x, z: other.z }));
    expect(events.at(-1)).toEqual({ type: "wrong", index: 1 });
    expect(round.got).toBe(0);
    expect(round.lock).toBeGreaterThan(0);
  });

  it("멀리 뻗은 채 버틴다 → 이불이 벗겨진다", () => {
    const round = newRound();
    begin(round);
    const events: RoundEvent[] = [];
    for (let time = 0; time < 3; time += STEP)
      events.push(...stepRound(round, STEP, { isDown: true, x: 0, z: HAND.z + REACH + 1 }));
    expect(events.some((e) => e.type === "slip")).toBe(true);
  });
});

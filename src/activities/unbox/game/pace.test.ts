import { describe, expect, it } from "vitest";

import { startRound } from "./round";
import { FRAGILE_FROM } from "./tapes";
import {
  CLUMSY,
  EXPERT,
  heedless,
  playRound,
  SLOW_EXACT,
  steady,
  strokeOnce,
  VERY_CLUMSY,
} from "./testing/pace";

const SEEDS = [1, 7, 42, 1234, 99991];
const HANDS = [1, 2, 3, 4];

// 같은 손으로 여러 판(씨앗)·여러 번(손의 씨앗) 긋는다
function plays(hand: typeof EXPERT) {
  return SEEDS.flatMap((seed) => HANDS.map((handSeed) => playRound(seed, hand, handSeed)));
}

function secondsOf(hand: typeof EXPERT): number[] {
  return plays(hand).map((pace) => pace.seconds);
}

describe("unbox pace — 한 판의 길이(폰 390×844)", () => {
  it("아주 천천히 정확히 긋는 손(초당 80px)도 110초 안에 깬다 — 삐끗은 없다(살살 구간은 느린 손에게 손해가 없다)", () => {
    for (const pace of plays(SLOW_EXACT)) {
      expect(pace.seconds).toBeLessThan(110);
      expect(pace.slips).toBe(0);
    }
  });

  it("서툰 손도, 많이 서툰 손도 2분 안에 깬다", () => {
    expect(Math.max(...secondsOf(CLUMSY))).toBeLessThan(120);
    expect(Math.max(...secondsOf(VERY_CLUMSY))).toBeLessThan(120);
  });

  it("실력이 기록에 실린다: 서툰 손은 잘하는 손보다 1.4배 넘게 걸린다", () => {
    const expert = Math.max(...secondsOf(EXPERT)),
      clumsy = Math.min(...secondsOf(CLUMSY));
    expect(expert * 1.4).toBeLessThan(clumsy);
  });

  it("잘하는 손은 38~52초에 깬다", () => {
    for (const seconds of secondsOf(EXPERT)) {
      expect(seconds).toBeGreaterThan(38);
      expect(seconds).toBeLessThan(52);
    }
  });

  it("살살 구간이 빠른 손만 늦춘다: 초당 420px 로 긋는 손은 구간에서 줄여야 해서 22초를 넘기고, 초당 80px 손은 그대로다", () => {
    for (const seconds of secondsOf(steady(420))) expect(seconds).toBeGreaterThan(22);
  });

  it("살살 구간을 모르고 제 빠르기로 긋는 빠른 손은 구간이 처음 나오는 넷째 상자에서 삐끗한다", () => {
    const round = startRound(7),
      hand = heedless(steady(420));
    let slipped = false;
    while (round.opened < FRAGILE_FROM) strokeOnce(round, hand);
    for (let k = 0; k < 5; k += 1) slipped = strokeOnce(round, hand) === "slip" || slipped;
    expect(round.opened).toBe(FRAGILE_FROM);
    expect(round.slipCause).toBe("rush");
    expect(slipped).toBe(true);
  });

  it("공정: 삐끗하지 않는 손은 어느 판에서든 기록이 같다(모양이 달라도 1초 안)", () => {
    for (const hand of [SLOW_EXACT, EXPERT]) {
      const seconds = secondsOf(hand),
        spread = Math.max(...seconds) - Math.min(...seconds);
      expect(spread).toBeLessThan(1);
    }
  });

  it("긴 숙제가 없다: 천천히 긋는 손도 어느 상자에서든 15초를 넘기지 않는다", () => {
    for (const pace of plays(SLOW_EXACT)) expect(Math.max(...pace.boxes)).toBeLessThan(15);
  });

  it("잘하는 손은 어느 상자에서든 9초를 넘기지 않는다 — 살살만 한참 긋는 상자가 없다", () => {
    for (const pace of plays(EXPERT)) expect(Math.max(...pace.boxes)).toBeLessThan(9);
  });
});

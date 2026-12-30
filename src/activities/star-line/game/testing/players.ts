import { seeded } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

import type { Round } from "../round";
import { drag, isStunned, lift, press, startRound, targetStar, tick, tipStar } from "../round";
import { passerAt, starAt } from "../sky";
import type { Point } from "../view";
import { PHONE_ARENA, gap, gapToLine } from "../view";

// 사람 모형. 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다.
// 손은 16ms 마다 한 번 움직인다. 보는 손은 선 하나를 긋기 전에 그 선을 긋는 동안 지나가는 것이 걸리나 보고,
// 걸리면 빠질 때까지 손끝 별을 누른 채 기다린다. 서툰 손은 느리고 떨리며 두 번에 한 번만 본다 —
// 그러다 한 번 끊기면 그 별자리에서는 늘 보고 긋는다. 안 보는 손은 끊겨 봐도 끝내 안 본다.
// 떼는 손은 잘하는 손과 같되 별자리마다 손을 두 번 뗐다 다시 잡는다(예전에 통하던 꼼수 — 이제는 시간만 든다).
// 마구 긋는 손은 아무 데나 누르고 아무 데로나 긋는다

/** 손 하나 */
export interface Hand {
  /** 새 별자리를 보고 첫 별에 손을 대기까지(ms) */
  lookMs: number;
  /** 별 하나에 닿고 다음 별로 떠나기까지(ms) */
  aimMs: number;
  /** 긋는 빠르기(단위/초) */
  speed: number;
  /** 긋는 손이 옆으로 떨리는 폭(단위) */
  wobble: number;
  /** 선을 긋기 전에 하늘을 살필 확률. 0 이면 끊겨 봐도 끝내 안 본다 */
  watchful: number;
  /** 놓치거나 끊긴 뒤 다시 잡기까지(ms, 못 잡는 시간이 끝나고부터) */
  regrabMs: number;
  /** 별자리마다 일부러 손을 뗐다 다시 잡는 수 */
  lifts: number;
}

/** 잘하는 손: 몇 판 해 본 사람 */
export const SKILLED: Hand = {
  lookMs: 500,
  aimMs: 200,
  speed: 1.2,
  wobble: 0,
  watchful: 1,
  regrabMs: 350,
  lifts: 0,
};

/** 서툰 손: 처음 해 보는, 느리고 조심성 없는 사람 */
export const CLUMSY: Hand = {
  lookMs: 1100,
  aimMs: 600,
  speed: 0.75,
  wobble: 0.025,
  watchful: 0.5,
  regrabMs: 800,
  lifts: 0,
};

/** 아주 빠른 손: 손이 빠르고 망설임이 없다 */
export const QUICK: Hand = {
  lookMs: 250,
  aimMs: 30,
  speed: 2.7,
  wobble: 0,
  watchful: 1,
  regrabMs: 50,
  lifts: 0,
};

/** 느리지만 다 보고 긋는 손 */
export const PATIENT: Hand = { ...CLUMSY, wobble: 0, watchful: 1 };

/** 같은 손이 지나가는 것을 아예 안 보고 긋는다 */
export function blind(hand: Hand): Hand {
  return { ...hand, watchful: 0 };
}

/** 떼는 손: 별자리마다 두 번 뗐다 잡는다 */
export const LIFTER: Hand = { ...SKILLED, lifts: 2 };

/** 한 판을 돈 결과: 깼나, 기록(ms, 끊겨서 붙은 시간까지), 놓친 수(엉뚱한 별 + 끊김), 반짝한 수, 틈을 기다린 시간(ms) */
export interface Result {
  isCleared: boolean;
  ms: number;
  slips: number;
  sparks: number;
  waitedMs: number;
}

const STEP = 16;
/** 한 번 뗐다 다시 잡는 데 드는 시간(ms) */
const LIFT_MS = 120;
/** 이만큼(ms) 기다려도 틈이 없으면 그냥 긋는다 */
const PATIENCE = 7000;
/** 선을 다 긋고도 이만큼(ms)은 더 비어 있어야 긋는다 */
const MARGIN_MS = 150;

/** 손 모형으로 한 판을 돈다(limitMs 안에 못 깨면 그만둔다) */
export function playRound(hand: Hand, seed: number, limitMs = 300000): Result {
  const round = startRound(8, seed, PHONE_ARENA),
    rng = seeded(seed * 7919 + 13);
  const player = new Player(hand, round, rng);
  let now = 0;
  while (round.phase !== "cleared" && now < limitMs) {
    now += STEP;
    tick(round, now);
    player.step(now);
  }
  return { ...resultOf(round, now), waitedMs: player.waitedMs };
}

/** 마구 긋는 손으로 한 판을 돈다: 아무 데나 누르고 아무 데로나 빠르게 긋는다 */
export function scribbleRound(seed: number, limitMs = 300000): Result {
  const round = startRound(8, seed, PHONE_ARENA),
    rng = seeded(seed * 104729 + 7),
    { w, h } = PHONE_ARENA;
  let now = 0,
    finger: Point = { x: w / 2, y: h / 2 },
    goal: Point = finger;
  while (round.phase !== "cleared" && now < limitMs) {
    now += STEP;
    tick(round, now);
    if (gap(finger, goal) < 0.02) goal = { x: rng() * w, y: rng() * h };
    finger = toward(finger, goal, 2.5 * (STEP / 1000));
    if (round.isHeld) drag(round, finger, now);
    else if (rng() < 0.15) press(round, finger, now);
    if (round.isHeld && rng() < 0.01) lift(round);
  }
  return resultOf(round, now);
}

/** 가만히 두는 손으로 한 판을 돈다 */
export function idleRound(seed: number, limitMs = 300000): Result {
  const round = startRound(8, seed, PHONE_ARENA);
  let now = 0;
  while (round.phase !== "cleared" && now < limitMs) {
    now += STEP * 10;
    tick(round, now);
  }
  return resultOf(round, now);
}

/* ─── 내부 ─────────────────────────── */

function resultOf(round: Round, ms: number): Result {
  return {
    isCleared: round.phase === "cleared",
    ms: ms + round.penaltyMs,
    slips: round.slips,
    sparks: round.sparks,
    waitedMs: 0,
  };
}

class Player {
  private finger: Point = { x: 0.5, y: 1.2 };
  /** 이때까지는 쉰다(보는 중, 겨누는 중, 다시 잡으러 가는 중) */
  private restUntil: number;
  private sky: Round["sky"];
  private wobblePhase = 0;
  /** 이번 선에서 하늘을 살피기로 했나, 이미 긋기 시작했나 */
  private isWatching = true;
  private isGoing = false;
  /** 틈을 기다리기 시작한 때 */
  private waitingSince: number | null = null;
  /** 이 별자리에서 일부러 뗀 수 */
  private lifted = 0;
  /** 틈을 기다리느라 아무것도 못 한 시간(ms) */
  waitedMs = 0;

  constructor(
    private readonly hand: Hand,
    private readonly round: Round,
    private readonly rng: Rng,
  ) {
    this.sky = round.sky;
    this.restUntil = hand.lookMs;
  }

  step(now: number) {
    const { round, hand } = this;
    if (round.phase !== "draw") return;
    if (round.sky !== this.sky) {
      this.sky = round.sky;
      this.lifted = 0;
      this.restUntil = now + hand.lookMs;
    }
    if (isStunned(round, now)) {
      this.restUntil = round.stunUntil + hand.regrabMs;
      return;
    }
    if (now < this.restUntil) return;
    if (!round.isHeld) {
      this.grab(now);
      return;
    }
    const target = targetStar(round);
    if (target === null) return;
    if (this.lifted < hand.lifts && round.reached === 1) {
      this.lifted += 1;
      lift(round);
      this.restUntil = now + LIFT_MS;
      return;
    }
    const goal = starAt(round.sky, target, now);
    const isCareful = hand.watchful > 0 && (this.isWatching || round.cutsHere > 0);
    if (!this.isGoing && isCareful && this.isBlocked(goal, now)) {
      this.waitingSince ??= now;
      if (now - this.waitingSince < PATIENCE) {
        this.waitedMs += STEP;
        return;
      }
    }
    this.isGoing = true;
    this.waitingSince = null;
    const before = round.reached;
    this.wobblePhase += 0.5;
    const aim = this.shaky(goal);
    this.finger = toward(this.finger, aim, hand.speed * (STEP / 1000));
    const events = drag(round, this.finger, now);
    if (round.reached > before && round.isHeld) this.arrived(now);
    return events;
  }

  // 손을 댄다: 첫 별이나 손끝 별에
  private grab(now: number) {
    const { round, hand } = this;
    const tip = tipStar(round),
      star = tip ?? round.sky.path[0],
      at = starAt(round.sky, star, now);
    this.finger = at;
    press(round, at, now);
    this.restUntil = now + hand.aimMs;
    this.isGoing = false;
    this.isWatching = this.rng() < hand.watchful;
  }

  private arrived(now: number) {
    const { round, hand } = this;
    this.finger = starAt(round.sky, round.sky.path[round.reached - 1], now);
    this.restUntil = now + hand.aimMs;
    this.isGoing = false;
    this.isWatching = this.rng() < hand.watchful;
  }

  // 떨리는 손은 가는 길의 옆으로 흔들린다(별 가까이에서는 모은다)
  private shaky(goal: Point): Point {
    const { hand, finger } = this,
      far = gap(finger, goal);
    if (hand.wobble === 0 || far < 0.1) return goal;
    const sway = Math.sin(this.wobblePhase) * hand.wobble,
      dx = (goal.x - finger.x) / far,
      dy = (goal.y - finger.y) / far;
    return { x: goal.x - dy * sway, y: goal.y + dx * sway };
  }

  // 그으려는 선에, 그 선을 긋는 동안 지나가는 것이 들어오나(다 그은 선은 안 끊기니 지금 그을 선만 본다)
  private isBlocked(goal: Point, now: number): boolean {
    const { round, hand, finger } = this,
      { sky } = round,
      travel = (gap(finger, goal) / hand.speed) * 1000,
      until = travel + MARGIN_MS;
    for (const passer of sky.passers)
      for (let later = 0; later <= until; later += 50) {
        const at = passerAt(passer, now + later);
        if (at && gapToLine(at, finger, goal) < passer.r + 0.03) return true;
      }
    return false;
  }
}

function toward(from: Point, to: Point, reach: number): Point {
  const far = gap(from, to);
  if (far <= reach) return to;
  const t = reach / far;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

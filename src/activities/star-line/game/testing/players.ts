import type { Rng } from "../rng";
import { seeded } from "../rng";
import type { Round } from "../round";
import {
  drag,
  isStunned,
  lift,
  isGuided,
  litStars,
  peekEnd,
  peekTime,
  press,
  startRound,
  targetStar,
  tick,
  tipStar,
} from "../round";
import { isHidden, planeAt, starAt } from "../sky";
import type { Point } from "../view";
import { PHONE_ARENA, gap, gapToLine } from "../view";

// 사람 모형. 가정이다 — 숫자는 '이 가정에서 이렇다'는 뜻이다.
// 손은 16ms 마다 한 번 움직인다. 잘하는 손은 비행기가 지나갈 길을 보고 기다리고, 구름 뒤의 별을 기억한다.
// 서툰 손은 느리고 떨리며, 구름이 걷힐 때까지 기다리고, 비행기를 가끔 못 보고, 가끔 손이 떨어진다.
// 비춰 준 차례: 잘하는 손은 별이 비치는 대로 떠나고 다 기억한다. 서툰 손은 다 비춘 뒤에 떠나고 가끔 엉뚱한 별로 간다.
// 기다리는 손은 외우지 않는다 — 지금 비치는 별만 따라가고, 꺼지면 다시 비춰 줄 때까지 기다린다.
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
  /** 구름에 가린 별을 기억해서 그냥 긋나(아니면 걷힐 때까지 기다린다) */
  remembers: boolean;
  /** 선을 긋기 전에 비행기를 살필 확률 */
  watchful: number;
  /** 별에 닿을 때마다 손이 떨어질 확률 */
  fumble: number;
  /** 손을 놓친 뒤 다시 잡기까지(ms, 못 잡는 시간이 끝나고부터) */
  regrabMs: number;
  /** 비친 별을 보고 알아채기까지(ms) */
  noticeMs: number;
  /** 다 비출 때까지 보고 나서 떠나나(아니면 비치는 대로 떠난다) */
  watchesAll: boolean;
  /** 비춰 준 별 하나를 잊고 엉뚱한 별로 갈 확률 */
  forget: number;
  /** 외우나(아니면 지금 비치는 별만 따라간다) */
  memorizes: boolean;
}

/** 잘하는 손: 몇 판 해 본 사람 */
export const SKILLED: Hand = {
  lookMs: 500,
  aimMs: 200,
  speed: 1.2,
  wobble: 0,
  remembers: true,
  watchful: 1,
  fumble: 0,
  regrabMs: 350,
  noticeMs: 300,
  watchesAll: false,
  forget: 0,
  memorizes: true,
};

/** 서툰 손: 처음 해 보는, 느리고 조심성 없는 사람 */
export const CLUMSY: Hand = {
  lookMs: 1100,
  aimMs: 450,
  speed: 0.75,
  wobble: 0.03,
  remembers: false,
  watchful: 0.5,
  fumble: 0.05,
  regrabMs: 800,
  noticeMs: 450,
  watchesAll: true,
  forget: 0.12,
  memorizes: true,
};

/** 기다리는 손: 손은 잘하는 손만큼 빠르지만 외우지 않고, 비춰 줄 때만 따라간다 */
export const WAITER: Hand = { ...SKILLED, memorizes: false };

/** 한 판을 돈 결과: 깼나, 걸린 시간(ms), 놓친 수 */
export interface Result {
  isCleared: boolean;
  ms: number;
  slips: number;
}

const STEP = 16;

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
  return { isCleared: round.phase === "cleared", ms: now, slips: round.slips };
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
    if (round.isHeld && rng() < 0.01) lift(round, now);
  }
  return { isCleared: round.phase === "cleared", ms: now, slips: round.slips };
}

/** 가만히 두는 손으로 한 판을 돈다 */
export function idleRound(seed: number, limitMs = 300000): Result {
  const round = startRound(8, seed, PHONE_ARENA);
  let now = 0;
  while (round.phase !== "cleared" && now < limitMs) {
    now += STEP * 10;
    tick(round, now);
  }
  return { isCleared: round.phase === "cleared", ms: now, slips: round.slips };
}

/* ─── 내부 ─────────────────────────── */

class Player {
  private finger: Point = { x: 0.5, y: 1.2 };
  /** 이때까지는 쉰다(보는 중, 겨누는 중, 다시 잡으러 가는 중) */
  private restUntil: number;
  private sky: Round["sky"];
  private wobblePhase = 0;
  /** 이번 선에서 비행기를 살피기로 했나 */
  private isWatching = true;
  /** 잊어서 잘못 가고 있는 별(없으면 null) */
  private mistaken: number | null = null;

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
      this.restUntil = now + hand.lookMs;
    }
    if (now < this.restUntil) return;
    if (!round.isHeld) {
      this.grab(now);
      return;
    }
    const target = targetStar(round);
    if (target === null) return;
    if (!this.knows(now)) return;
    if (!hand.remembers && isHidden(round.sky, target, now)) return;
    const goal = starAt(round.sky, this.mistaken ?? target, now);
    if (this.isWatching && this.isPlaneComing(goal, now)) return;
    const before = round.reached;
    this.wobblePhase += 0.5;
    const aim = this.shaky(goal);
    this.finger = toward(this.finger, aim, hand.speed * (STEP / 1000));
    const events = drag(round, this.finger, now);
    if (events.some((event) => event.type === "slip")) {
      this.restUntil = round.stunUntil + hand.regrabMs;
      this.mistaken = null;
      return;
    }
    if (round.reached > before) this.arrived(now);
  }

  // 손을 댄다: 첫 별이나 손끝 별에(못 잡는 중이면 기다린다)
  private grab(now: number) {
    const { round, hand } = this;
    if (isStunned(round, now)) return;
    const tip = tipStar(round),
      star = tip ?? round.sky.path[0],
      at = starAt(round.sky, star, now);
    this.finger = at;
    press(round, at, now);
    this.restUntil = now + hand.aimMs;
    this.isWatching = this.rng() < hand.watchful;
  }

  // 이을 별이 어느 것인지 아나: 배우는 별자리는 늘 안다. 그 뒤로는 비친 것을 봐야 안다
  private knows(now: number): boolean {
    const { round, hand } = this;
    if (round.sky.stage.peek === 0 || isGuided(round)) return true;
    const shownAt = peekTime(round, round.reached);
    if (shownAt === null) return false;
    // 손을 대기 전의 첫 묶음은 누구나 끝까지 보고 시작한다
    const isAll = hand.watchesAll || round.reached <= 1,
      seenAt = isAll ? peekEnd(round) : shownAt;
    if (now < seenAt + hand.noticeMs) return false;
    // 외우지 않는 손은 이 묶음의 첫 별만 따라간다(나머지는 닿기 전에 꺼진다)
    return hand.memorizes || round.reached === round.peekFrom;
  }

  private arrived(now: number) {
    const { round, hand } = this;
    this.restUntil = now + hand.aimMs;
    this.isWatching = this.rng() < hand.watchful;
    this.mistaken = this.misremember();
    if (round.phase !== "draw" || this.rng() >= hand.fumble) return;
    lift(round, now);
    this.restUntil = now + hand.regrabMs;
  }

  // 잊었다: 이을 별 대신 가장 가까운 다른 별로 간다
  private misremember(): number | null {
    const { round, hand } = this,
      target = targetStar(round);
    const isShown = round.sky.stage.peek === 0 || isGuided(round);
    if (target === null || isShown || this.rng() >= hand.forget) return null;
    const lit = litStars(round),
      at = round.sky.stars[target];
    let best: number | null = null;
    round.sky.stars.forEach((star, i) => {
      if (lit[i] || i === target) return;
      if (best === null || gap(star, at) < gap(round.sky.stars[best], at)) best = i;
    });
    return best;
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

  // 가려는 길에, 가는 동안 비행기가 들어오나
  private isPlaneComing(goal: Point, now: number): boolean {
    const { round, hand, finger } = this,
      travel = (gap(finger, goal) / hand.speed) * 1000;
    for (const plane of round.sky.planes)
      for (let ahead = 0; ahead <= travel + 200; ahead += 50) {
        const at = planeAt(plane, now + ahead);
        if (gapToLine(at, finger, goal) < 0.12) return true;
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

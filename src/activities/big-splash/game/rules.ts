import { ease } from "@/lib/avatar/motion";
import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import { TARGET } from "../goal";

// 퇴근하고 풍덩의 규칙(화면을 모른다). 고래가 쏘아 올린 몸이 공중에서 돌다 물에 떨어진다.
// 누르고 있는 동안만 돌고, 떼면 그 자세로 멈춘다. 똑바로 설 때 떼면 돈 바퀴 수가 그대로 점수, 기운 채 떨어지면 배치기다

const TURN = Math.PI * 2,
  DEG = Math.PI / 180;
/** 떨어지는 힘(m/s²) · 떨어지는 가장 큰 빠르기(m/s) — 높은 데서 떨어져도 물이 보이고 나서 손쓸 틈이 있다 */
const GRAVITY = 10,
  TERMINAL = 9;
/** 몸 가운데가 이 높이에 오면 물에 닿은 것이다 · 쏘아 올려지는 높이(m) */
export const TOUCH = 0.6,
  PERCH = 1.9;
/** 고래가 볼을 부풀리는 시간 · 깨끗이 들어가 물속에 있는 시간 · 배치기 · 몸을 만 채 풍덩(초) */
export const SIT = 0.5,
  UNDER = 0.42,
  FLOP = 1.4,
  BALL = 1;
/** 몸을 마는 빠르기 · 펴는 빠르기 · 똑바로 뗀 몸이 수직으로 서는 빠르기(1초에 다가가는 몫) */
const CURL = 20,
  OPEN = 26,
  SETTLE = 24;
/** 사람의 손은 본 것보다 늦다: 똑바른 때를 지나 이만큼(초) 안에 뗀 손까지 받아 준다 */
const LATE = 0.067;
/** 받아 주는 각의 한도(rad): 이르게 · 늦게. 누운 몸이 서는 일은 없다 */
const MOST_EARLY = 42 * DEG,
  MOST_LATE = 66 * DEG;
/** 한 바퀴를 이만큼(rad) 남겼을 때부터 돈 것으로 센다 */
const NEARLY = 0.5;
/** 이보다 덜 편 몸은 만 채로 떨어진 것이다 */
const STRAIGHT = 0.45;
/** 똑바른 때와 이만큼(rad) 안이면 PERFECT */
const PERFECT = 10 * DEG;
/** 딸꾹: 떨어지다 이 높이에서 다시 이 빠르기로 솟는다 */
const HIC = { at: 2.9, up: 6.4 } as const;
/** 갈매기: 꼭대기를 지나 이만큼(초) 뒤에 부딪힌다 · 밀리는 각(rad) · 미는 시간(초) */
const GULL = { after: 0.12, push: 95 * DEG, span: 0.16 } as const;
/** 이만큼 남으면 구름 위까지 한 번에 쏜다 */
const LAST = 6;
/** 틀릴 때마다 넓혀 주는 각과 그 한도(rad) */
const EASE = 10 * DEG,
  MOST_EASE = 24 * DEG;
/** 배우는 뜀: 도는 동안 떨어지는 빠르기의 몫 · 뗄 때에 멈춰 기다리는 시간(초) · 이만큼(rad)도 안 돌았으면 꼭대기에 떠서 누르기를 기다린다 */
const LESSON = { fall: 0.5, wait: 1.8, still: 0.3 * TURN } as const;

/** 공중에서 생기는 일 */
export type Twist = "none" | "tube" | "gull" | "hic" | "sky";

/** 그때의 어려움. fast: 만 몸이 도는 빠르기(바퀴/초), wide: 받아 주는 각(rad) */
interface Level {
  fast: number;
  wide: number;
  heights: readonly number[];
}

const LEARN: Level = { fast: 1.1, wide: 26 * DEG, heights: [5.2] },
  ACTS: readonly Level[] = [
    { fast: 1.65, wide: 13 * DEG, heights: [5, 6.6, 4.2] },
    { fast: 1.8, wide: 11 * DEG, heights: [6.8, 4.4, 5.6] },
    { fast: 1.95, wide: 9 * DEG, heights: [4.6, 7.2, 5.8] },
  ],
  RUSH: Level = { fast: 2.1, wide: 8 * DEG, heights: [7.4, 4.4, 6, 5.2] },
  SKY: Level = { fast: 1.9, wide: 16 * DEG, heights: [21] };
/** 아무 일 없이 높이 오르는 번의 높이(m) */
const CALM = 8.2;
/** 한 장에서 같은 일은 이 횟수까지만 생긴다. 그 뒤로는 아무 일 없이 오른다 */
const MOST_SAME = 4;
/** 이 점수부터 그 장: 배우는 한 번 다음의 셋과 몰아치기 */
const GATES = [1, 10, 19, 29] as const;

/** 쏘아 올려질 한 번 */
export interface Jump {
  height: number;
  twist: Twist;
  /** 갈매기가 오는 쪽(+1 은 몸 앞) — 앞에서 오면 거꾸로 밀린다 */
  side: 1 | -1;
}

/** 지금의 장면: 기다림 · 고래 머리 위 · 공중 · 물속 · 배치기 · 만 채 풍덩 · 깼다 */
export type Phase = "ready" | "sit" | "air" | "under" | "flop" | "ball" | "done";

/** 일어난 일 */
export type Happening =
  | { type: "launch"; jump: Jump }
  | { type: "tuck" }
  /** 손을 뗐다: 똑바로 · 기운 채 */
  | { type: "set" }
  | { type: "tilt" }
  | { type: "flip"; count: number }
  | { type: "gull"; side: number }
  | { type: "hic" }
  | {
      type: "clean";
      flips: number;
      combo: number;
      isPerfect: boolean;
      isHead: boolean;
      /** 튜브를 꿰었나 · 튜브에 끼었나 */
      tube: "none" | "through" | "stuck";
    }
  | { type: "dry" }
  | { type: "flop"; lost: number; isEarly: boolean }
  | { type: "ball"; lost: number }
  | { type: "act"; act: number }
  | { type: "sit"; jump: Jump }
  | { type: "clear" };

/** 한 판 */
export class Diver {
  phase: Phase = "ready";
  /** 이 장면이 시작하고 지난 시간 · 판이 시작하고 지난 시간(초) */
  since = 0;
  time = 0;
  score = 0;
  misses = 0;
  combo = 0;
  bestCombo = 0;
  jumps = 0;
  act = 0;
  /** 몸 가운데의 높이 · 빠르기 */
  y = PERCH;
  vy = 0;
  /** 쏘아 올려진 뒤 앞으로 돈 각(rad) · 도는 빠르기(rad/s) · 만 정도(0..1) */
  angle = 0;
  spin = 0;
  tuck = 0;
  isHeld = false;
  jump: Jump;
  /** 섞은 세 장의 차례 */
  readonly twists: readonly Twist[];
  private slips = 0;
  /** 똑바로 뗀 몸이 설 각(rad). 아직 누르고 있거나 기운 채 떼었으면 null */
  private goal: number | null = null;
  /** 똑바른 때와 거의 어긋나지 않게 떼었다 */
  private isSharp = false;
  private wasHeld = false;
  /** 배우는 뜀에서 뗄 때를 기다려 준 시간(초) */
  private waited = 0;
  /** 딸꾹 하고 다시 솟은 지(초). 아직이면 -1 */
  sinceHic = -1;
  /** 갈매기에 밀리는 중: 남은 시간(초). 아직이면 -1 */
  private shove = -1;
  private gullAt = Infinity;
  private shown = 0;
  private bag: number[] = [];
  private turnOfTwist = 0;
  private lastTwist: Twist = "none";
  /** 이번 장에서 그 일이 생긴 횟수 */
  private readonly seen = new Map<Twist, number>();

  /** isTaught: 깨 본 손. 배우는 뜀을 건너뛴다 */
  constructor(
    private readonly rng: Rng,
    isTaught = false,
  ) {
    this.act = isTaught ? 1 : 0;
    this.twists = shuffled<Twist>(["tube", "gull", "hic"], rng);
    this.jump = this.plan();
  }

  get isClear(): boolean {
    return this.phase === "done";
  }

  get level(): Level {
    if (this.jump.twist === "sky") return SKY;
    return this.act === 0 ? LEARN : this.act > ACTS.length ? RUSH : ACTS[this.act - 1];
  }

  /** 지금 받아 주는 각(rad) */
  get wide(): number {
    const eased = this.slips * EASE;
    return this.level.wide + Math.min(MOST_EASE, eased);
  }

  /** 지금까지 넘은 바퀴 */
  get flips(): number {
    return flipsOf(this.angle);
  }

  /** 물에 닿기까지 남은 시간(초). 딸꾹이 남았으면 그것까지 */
  get left(): number {
    const { y, vy, jump, sinceHic } = this;
    if (jump.twist !== "hic" || sinceHic >= 0) return fallTime(y, vy, TOUCH);
    return fallTime(y, vy, HIC.at) + fallTime(HIC.at, HIC.up, TOUCH);
  }

  /** 배우는 뜀인가 */
  get isLesson(): boolean {
    return this.act === 0;
  }

  /** 똑바로 펴고 떨어지는 중이다 */
  get isSet(): boolean {
    return this.goal !== null;
  }

  /** 지금 떼면 점수가 된다: 한 바퀴 넘게 돌았고 똑바로 서 있다 */
  get isLit(): boolean {
    const upright = nearestUpright(this.angle);
    return flipsOf(upright) > 0 && offUpright(this.angle) <= this.wide;
  }

  /** 배우는 뜀이 손을 기다린다: 누르기 · 떼기. 기다리지 않으면 null */
  get cue(): "hold" | "release" | null {
    if (!this.isLesson || this.phase !== "air") return null;
    if (!this.isHeld) return this.angle < LESSON.still ? "hold" : null;
    // 곧게 선 바로 그때 멈춘다
    const upright = nearestUpright(this.angle),
      isUp = Math.cos(upright) > 0 && offUpright(this.angle) <= PERFECT / 2;
    return this.isLit && isUp && this.vy < 0 && this.waited < LESSON.wait ? "release" : null;
  }

  /** 갈매기가 부딪히기까지(초). 오지 않거나 지났으면 null */
  get untilGull(): number | null {
    if (this.phase !== "air" || this.jump.twist !== "gull" || this.shove >= 0) return null;
    return this.gullAt - this.since;
  }

  /** 첫 손짓: 고래가 볼을 부풀린다 */
  begin(): Happening[] {
    if (this.phase !== "ready") return [];
    // 첫 손짓은 기다리지 않고 바로 쏜다
    const out: Happening[] = [];
    this.launch(out);
    return out;
  }

  advance(dt: number): Happening[] {
    const out: Happening[] = [];
    if (this.phase === "ready" || this.phase === "done") return out;
    this.time += dt;
    this.since += dt;
    if (this.phase === "air") this.fly(dt, out);
    else this.wait(out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  private wait(out: Happening[]) {
    const { phase, since } = this;
    if (phase === "sit") {
      if (since >= SIT) this.launch(out);
      return;
    }
    const long = phase === "flop" ? FLOP : phase === "ball" ? BALL : UNDER;
    if (since < long) return;
    this.enter("sit");
    this.y = PERCH;
    this.vy = 0;
    this.angle = 0;
    this.spin = 0;
    this.tuck = 0;
    this.jump = this.plan();
    out.push({ type: "sit", jump: this.jump });
  }

  private enter(phase: Phase) {
    this.phase = phase;
    this.since = 0;
  }

  private launch(out: Happening[]) {
    const { height } = this.jump,
      rise = height - PERCH;
    this.enter("air");
    this.jumps += 1;
    this.y = PERCH;
    const energy = 2 * GRAVITY * rise;
    this.vy = Math.sqrt(energy);
    this.angle = 0;
    this.spin = 0;
    this.tuck = 0;
    this.shown = 0;
    this.goal = null;
    this.isSharp = false;
    this.waited = 0;
    this.sinceHic = -1;
    this.shove = -1;
    this.gullAt = this.vy / GRAVITY + GULL.after;
    out.push({ type: "launch", jump: this.jump });
  }

  private fly(dt: number, out: Happening[]) {
    const { isHeld, cue } = this;
    this.grip(out);
    const before = this.tuck,
      rate = isHeld ? CURL : OPEN,
      share = ease(rate, dt);
    this.tuck += ((isHeld ? 1 : 0) - this.tuck) * share;
    if (before < 0.1 && this.tuck >= 0.1) out.push({ type: "tuck" });
    if (cue === "release") {
      // 뗄 때를 멈춰서 기다려 준다
      this.waited += dt;
      return;
    }
    const isSinking = this.isLesson && this.vy < 0,
      pace = !isSinking ? 1 : this.angle < LESSON.still ? 0 : isHeld ? LESSON.fall : 1;
    const fallen = dt * pace;
    this.fall(fallen, out);
    this.turn(dt);
    this.meetGull(dt, out);
    const { flips } = this;
    if (flips > this.shown) out.push({ type: "flip", count: flips });
    this.shown = flips;
    if (this.vy < 0 && this.y <= TOUCH) this.land(out);
  }

  // 누르고 떼는 순간: 똑바로 선 몸은 그대로 서고, 기운 몸은 기운 채로 남는다
  private grip(out: Happening[]) {
    const { isHeld, wasHeld } = this;
    this.wasHeld = isHeld;
    if (isHeld) this.goal = null;
    if (isHeld || !wasHeld || this.angle === 0) return;
    const upright = nearestUpright(this.angle),
      off = this.angle - upright;
    // 쏘아 올려진 자세로 되돌아가지는 않는다: 짧게 눌러도 그만큼은 돈다
    if (upright === 0 || !this.isCaught(off)) {
      out.push({ type: "tilt" });
      return;
    }
    this.goal = upright;
    this.isSharp = off >= -PERFECT && off <= PERFECT + this.lag * 0.6;
    if (flipsOf(upright) > 0) out.push({ type: "set" });
  }

  /** 손이 늦는 동안 몸이 더 도는 각(rad) */
  private get lag(): number {
    return this.level.fast * TURN * LATE;
  }

  /** 똑바른 각에서 이만큼 벗어난 몸을 받아 주나 */
  private isCaught(off: number): boolean {
    const late = this.wide + this.lag;
    return off >= -Math.min(MOST_EARLY, this.wide) && off <= Math.min(MOST_LATE, late);
  }

  private fall(dt: number, out: Happening[]) {
    const pulled = this.vy - GRAVITY * dt;
    this.vy = Math.max(-TERMINAL, pulled);
    this.y += this.vy * dt;
    if (this.sinceHic >= 0) this.sinceHic += dt;
    if (this.jump.twist === "hic" && this.sinceHic < 0 && this.vy < 0 && this.y <= HIC.at) {
      this.sinceHic = 0;
      this.vy = HIC.up;
      out.push({ type: "hic" });
    }
  }

  // 누르고 있는 동안만 돈다
  private turn(dt: number) {
    const { goal } = this;
    this.spin = this.isHeld ? this.level.fast * TURN * this.tuck : 0;
    this.angle += this.spin * dt;
    if (goal !== null) this.angle += (goal - this.angle) * ease(SETTLE, dt);
  }

  private meetGull(dt: number, out: Happening[]) {
    if (this.jump.twist !== "gull") return;
    if (this.shove < 0 && this.since >= this.gullAt) {
      this.shove = GULL.span;
      this.goal = null;
      out.push({ type: "gull", side: this.jump.side });
    }
    if (this.shove <= 0) return;
    const pushed = Math.min(dt, this.shove);
    const rest = this.shove - dt;
    this.shove = Math.max(0, rest);
    this.angle += (-this.jump.side * GULL.push * pushed) / GULL.span;
  }

  private land(out: Happening[]) {
    this.angle = this.goal ?? this.angle;
    const upright = nearestUpright(this.angle),
      off = this.angle - upright,
      { flips } = this;
    if (this.tuck > STRAIGHT && this.goal === null) {
      this.slip("ball");
      out.push({ type: "ball", lost: flips });
      return;
    }
    if (Math.abs(off) > this.wide) {
      this.slip("flop");
      out.push({ type: "flop", lost: flips, isEarly: off < 0 });
      return;
    }
    this.enter("under");
    if (flips === 0) {
      this.combo = 0;
      if (!this.isLesson) this.misses += 1;
      out.push({ type: "dry" });
      return;
    }
    this.count(flips, out);
  }

  private count(flips: number, out: Happening[]) {
    const isPerfect = this.isSharp,
      hasTube = this.jump.twist === "tube";
    // 도움은 한 번 잘했다고 다 거두지 않는다. 한 번만 틀린 손에는 남지 않는다
    const halved = this.slips / 2;
    this.slips = Math.floor(halved);
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const total = this.score + flips;
    this.score = Math.min(TARGET, total);
    const isHead = halfTurns(this.angle) % 2 !== 0,
      tube = !hasTube ? "none" : isPerfect ? "through" : "stuck";
    out.push({ type: "clean", flips, combo: this.combo, isPerfect, isHead, tube });
    if (this.score >= TARGET) {
      this.enter("done");
      out.push({ type: "clear" });
      return;
    }
    const act = GATES.filter((gate) => this.score >= gate).length;
    if (act === this.act) return;
    this.act = act;
    this.bag = [];
    this.turnOfTwist = 0;
    this.seen.clear();
    out.push({ type: "act", act });
  }

  private slip(phase: "flop" | "ball") {
    this.enter(phase);
    this.combo = 0;
    // 배우는 뜀은 틀려도 적지 않는다
    if (this.isLesson) return;
    this.misses += 1;
    this.slips += 1;
  }

  // 다음 한 번: 높이는 주머니에서 꺼내(운으로 기록이 갈리지 않게) 쓰고, 장마다 제 일이 번갈아 생긴다
  private plan(): Jump {
    const side = this.rng() < 0.5 ? 1 : -1;
    if (TARGET - this.score <= LAST) return { height: SKY.heights[0], twist: "sky", side };
    const { act } = this,
      level = act === 0 ? LEARN : act > ACTS.length ? RUSH : ACTS[act - 1];
    if (this.bag.length === 0) {
      const order = level.heights.map((_, i) => i);
      this.bag = shuffled(order, this.rng);
    }
    const twist = this.nextTwist();
    if (act > 0 && twist === "none") return { height: CALM, twist, side };
    const height = level.heights[this.bag.pop() ?? 0];
    return { height, twist, side };
  }

  // 장마다 새 일이 먼저 혼자 나오고, 앞에 나온 일들과 쉬는 번이 그 뒤를 번갈아 잇는다. 몰아치기에는 쉬는 번이 없다
  private nextTwist(): Twist {
    const { act, twists, seen } = this;
    if (act === 0) return "none";
    const known = twists.slice(0, act).reverse(),
      order: readonly Twist[] = act > ACTS.length ? twists : [...known, "none"];
    // 바로 앞 번과 같은 일은 건너뛴다. 장이 바뀌는 자리에서도 이어지지 않는다
    for (let tries = 0; tries < order.length; tries += 1) {
      const twist = order[this.turnOfTwist % order.length],
        times = (seen.get(twist) ?? 0) + 1;
      this.turnOfTwist += 1;
      if (twist === this.lastTwist || times > MOST_SAME) continue;
      seen.set(twist, times);
      this.lastTwist = twist;
      return twist;
    }
    this.lastTwist = "none";
    return "none";
  }
}

/** 똑바로 선 것(발부터·머리부터)에서 벗어난 각(rad, 0..π/2) */
export function offUpright(angle: number): number {
  const turned = angle / Math.PI,
    off = turned - Math.round(turned);
  return Math.abs(off) * Math.PI;
}

/** 그 각까지 돈 바퀴 수 */
function flipsOf(angle: number): number {
  const turns = (angle + NEARLY) / TURN,
    whole = Math.floor(turns);
  return Math.max(0, whole);
}

/** 가장 가까운 똑바른 자세까지 반 바퀴를 몇 번 돌았나 */
function halfTurns(angle: number): number {
  const turned = angle / Math.PI;
  return Math.round(turned);
}

/** 가장 가까운 똑바른 각(rad) */
function nearestUpright(angle: number): number {
  return halfTurns(angle) * Math.PI;
}

/** 높이 y 에서 빠르기 vy 로 to 까지 떨어지는 시간(초) */
function fallTime(y: number, vy: number, to: number): number {
  const untilFull = (vy + TERMINAL) / GRAVITY,
    fallen = vy * untilFull - (GRAVITY * untilFull * untilFull) / 2,
    at = y + fallen;
  if (at > to) return untilFull + (at - to) / TERMINAL;
  const squared = vy * vy + 2 * GRAVITY * (y - to),
    safe = Math.max(0, squared);
  return (vy + Math.sqrt(safe)) / GRAVITY;
}

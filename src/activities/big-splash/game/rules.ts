import { ease } from "@/lib/avatar/motion";
import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import { TARGET } from "../goal";

// 퇴근하고 풍덩의 규칙(화면을 모른다). 고래가 쏘아 올린 몸이 공중에서 돌다 물에 떨어진다.
// 누르면 몸을 말아 빨리 돌고 떼면 편다. 물에 닿는 순간 똑바로(발부터든 머리부터든)면 돈 만큼 센다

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
/** 몸을 마는 빠르기 · 펴는 빠르기(1초에 다가가는 몫) */
const CURL = 20,
  OPEN = 26;
/** 떨어질 각을 미리 돌려 보는 한 걸음(초) */
const STEP = 1 / 120;
/** 아직 말고 있는데 물까지 이만큼(초) 남았으면 이미 늦었다 */
const TOO_LATE = 0.06;
/** 보이는 것보다 이만큼 더 받아 준다: 막대가 초록일 때 뗀 손은 꼭 들어간다 */
const GRACE = 3 * DEG;
/** 사람의 손은 본 것보다 늦다: 막대가 초록이던 때부터 이만큼(초) 안에 뗀 손은 초록일 때 뗀 것으로 친다(50ms 에 화면 한 장을 더한 것) */
export const LATE = 0.067;
/** 물까지 이만큼(초) 남았을 때부터 초록이었는지를 기억한다: 막대는 1초 남았을 때부터 보인다 */
const SEEN = 1;
/** 이보다 덜 편 몸은 만 채로 떨어진 것이다 */
const STRAIGHT = 0.45;
/** 이 안이면 PERFECT(rad) · 그때의 덤 · 튜브를 꿰었을 때의 덤 */
export const PERFECT = 9 * DEG;
const PERFECT_BONUS = 1,
  TUBE_BONUS = 3;
/** 딸꾹: 떨어지다 이 높이에서 다시 이 빠르기로 솟는다 */
const HIC = { at: 2.9, up: 6.4 } as const;
/** 갈매기: 꼭대기를 지나 이만큼(초) 뒤에 부딪힌다 · 밀리는 각(rad) · 미는 시간(초) */
const GULL = { after: 0.12, push: 95 * DEG, span: 0.16 } as const;
/** 이만큼 남으면 구름 위까지 한 번에 쏜다 */
const LAST = 9;
/** 틀릴 때마다 넓혀 주는 각과 그 한도(rad) */
const EASE = 10 * DEG,
  MOST_EASE = 24 * DEG;

/** 공중에서 생기는 일 */
export type Twist = "none" | "tube" | "gull" | "hic" | "sky";

/** 그때의 어려움. fast·slow: 만 몸·편 몸이 도는 빠르기(바퀴/초), wide: 받아 주는 각(rad), help: 편 몸이 알아서 서려고 도는 가장 큰 빠르기(바퀴/초) */
interface Level {
  fast: number;
  slow: number;
  wide: number;
  help: number;
  heights: readonly number[];
}

const LEARN: Level = { fast: 1.45, slow: 0.22, wide: 42 * DEG, help: 1.45, heights: [5.2] },
  ACTS: readonly Level[] = [
    { fast: 1.65, slow: 0.27, wide: 16 * DEG, help: 0, heights: [5, 6.6, 4.2] },
    { fast: 1.8, slow: 0.3, wide: 15 * DEG, help: 0, heights: [6.8, 4.4, 5.6] },
    { fast: 1.95, slow: 0.33, wide: 13 * DEG, help: 0, heights: [4.6, 7.2, 5.8] },
  ],
  RUSH: Level = { fast: 2.1, slow: 0.36, wide: 12 * DEG, help: 0, heights: [7.4, 4.4, 6, 5.2] },
  SKY: Level = { fast: 1.9, slow: 0.3, wide: 16 * DEG, help: 0, heights: [21] };
/** 아무 일 없이 높이 오르는 번의 높이(m) */
const CALM = 8.2;
/** 한 장에서 같은 일은 이 횟수까지만 생긴다. 그 뒤로는 아무 일 없이 오른다 */
const MOST_SAME = 4;
/** 이 점수부터 그 장: 배우기 다음의 셋과 몰아치기 */
const GATES = [5, 19, 33, 48] as const;

/** 공중의 몸: 돈 각(rad) · 만 정도(0..1) · 물까지 남은 시간(초) */
interface Pose {
  angle: number;
  tuck: number;
  left: number;
}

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
  | { type: "open" }
  | { type: "flip"; count: number }
  | { type: "gull"; side: number }
  | { type: "hic" }
  | {
      type: "clean";
      flips: number;
      gain: number;
      combo: number;
      isPerfect: boolean;
      isHead: boolean;
      /** 튜브를 꿰었나 · 튜브에 끼었나 */
      tube: "none" | "through" | "stuck";
    }
  | { type: "dry" }
  | { type: "flop"; lost: number; isClose: boolean }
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
  private hasSpun = false;
  /** 딸꾹 하고 다시 솟은 지(초). 아직이면 -1 */
  sinceHic = -1;
  /** 갈매기에 밀리는 중: 남은 시간(초). 아직이면 -1 */
  private shove = -1;
  private gullAt = Infinity;
  /** 누른 채로 마지막으로 초록이던 지(초) · 그때 떼었으면 닿았을 각(rad) */
  private sinceLined = Infinity;
  private linedAt = 0;
  /** 조금 늦게 뗀 손을 받아 주었다 · 닿을 때까지 나누어 되돌릴 각(rad) */
  private isSaved = false;
  private owed = 0;
  private shown = 0;
  private bag: number[] = [];
  private turnOfTwist = 0;
  private lastTwist: Twist = "none";
  /** 이번 장에서 그 일이 생긴 횟수 */
  private readonly seen = new Map<Twist, number>();

  constructor(private readonly rng: Rng) {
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

  /** 지금 손을 떼고 그대로 두면 물에 닿을 때의 각(rad). 갈매기에 밀릴 몫까지 */
  get landing(): number {
    const { level, tuck, hasSpun, isHeld, jump } = this;
    if (!hasSpun && !isHeld && this.untilGull === null) return this.angle;
    if (level.help > 0) return this.helpedLanding() + this.owed;
    const slow = level.slow * TURN,
      { left } = this,
      opened = ease(OPEN, left),
      coast = ((level.fast * TURN - slow) * tuck * opened) / OPEN,
      ahead = this.shove >= 0 ? this.shove : GULL.span,
      shoved = jump.twist === "gull" ? (-jump.side * GULL.push * ahead) / GULL.span : 0;
    return this.angle + coast + slow * left + shoved + this.owed;
  }

  /** 그대로 두면 똑바로 들어가 세어지나 */
  get isLined(): boolean {
    return this.isSaved || this.isGood(this.landing);
  }

  /** 이 각으로 닿으면 세어지나 */
  private isGood(landing: number): boolean {
    const still = this.tuck * (1 - ease(OPEN, this.left));
    // 펼 틈이 없으면 각이 맞아도 만 채로 떨어진다
    if (still > STRAIGHT || (this.isHeld && this.left < TOO_LATE)) return false;
    return flipsOf(landing) > 0 && offUpright(landing) <= this.wide;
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
    this.hasSpun = false;
    this.sinceHic = -1;
    this.shove = -1;
    this.sinceLined = Infinity;
    this.isSaved = false;
    this.owed = 0;
    this.gullAt = this.vy / GRAVITY + GULL.after;
    out.push({ type: "launch", jump: this.jump });
  }

  private fly(dt: number, out: Happening[]) {
    const { level, isHeld } = this;
    this.forgive(dt);
    const before = this.tuck,
      rate = isHeld ? CURL : OPEN,
      share = ease(rate, dt);
    this.tuck += ((isHeld ? 1 : 0) - this.tuck) * share;
    if (before < 0.1 && this.tuck >= 0.1) out.push({ type: "tuck" });
    if (before > 0.9 && this.tuck <= 0.9) out.push({ type: "open" });
    if (isHeld) this.hasSpun = true;

    const pulled = this.vy - GRAVITY * dt;
    this.vy = Math.max(-TERMINAL, pulled);
    this.y += this.vy * dt;
    if (this.sinceHic >= 0) this.sinceHic += dt;
    if (this.jump.twist === "hic" && this.sinceHic < 0 && this.vy < 0 && this.y <= HIC.at) {
      this.sinceHic = 0;
      this.vy = HIC.up;
      out.push({ type: "hic" });
    }

    // 한 번도 말지 않은 몸은 돌 힘이 없다: 선 채로 떨어진다(가만히 있는 손은 아무것도 얻지 못한다)
    const slow = this.hasSpun ? this.slowSpin(this) : 0,
      turning = slow + (level.fast * TURN - slow) * this.tuck;
    this.spin = turning;
    this.angle += turning * dt;
    this.meetGull(dt, out);
    this.repay(dt);
    const { flips } = this;
    if (flips > this.shown) out.push({ type: "flip", count: flips });
    this.shown = flips;
    if (this.vy < 0 && this.y <= TOUCH) this.land(out);
  }

  // 초록이 막 지나간 뒤에 뗀 손: 초록일 때 떼었으면 닿았을 각으로 되돌려 준다
  private forgive(dt: number) {
    if (this.isHeld) {
      // 받아 준 몸을 다시 말아도 그때까지는 초록이었다
      if (this.isSaved) this.sinceLined = 0;
      else this.sinceLined += dt;
      this.isSaved = false;
      this.owed = 0;
      if (this.left > SEEN) return;
      const { landing } = this;
      if (!this.isGood(landing)) return;
      this.sinceLined = 0;
      this.linedAt = landing;
      return;
    }
    const isLate = this.sinceLined <= LATE && !this.isLined;
    this.sinceLined = Infinity;
    if (!isLate) return;
    this.isSaved = true;
    this.owed = this.linedAt - this.landing;
  }

  // 되돌릴 각은 한 번에 튀지 않게 닿을 때까지 고르게 나눈다
  private repay(dt: number) {
    if (this.owed === 0) return;
    const ticks = this.left / dt + 1,
      part = this.owed / Math.max(1, ticks);
    this.angle += part;
    this.owed -= part;
  }

  // 배우는 동안 지금 떼면 닿을 각: 알아서 서는 몫까지 그대로 돌려 본다
  private helpedLanding(): number {
    const fast = this.level.fast * TURN,
      share = ease(OPEN, STEP);
    let { angle, tuck } = this;
    for (let { left } = this; left > 0; left -= STEP) {
      tuck -= tuck * share;
      const slow = this.slowSpin({ angle, tuck, left });
      angle += (slow + (fast - slow) * tuck) * STEP;
    }
    return angle;
  }

  // 편 몸이 도는 빠르기. 배우는 동안은 닿을 때 똑바로 서도록 빨라지거나 느려진다
  private slowSpin({ angle, tuck, left }: Pose): number {
    const { slow, help } = this.level,
      plain = slow * TURN;
    if (help <= 0 || tuck > 0.5 || this.isSaved) return plain;
    if (left < 0.03) return plain * 0.2;
    const landing = angle + plain * left,
      near = nearestUpright(landing),
      // 되돌아 돌지는 않는다: 이미 많이 지났으면 다음 똑바른 각까지 마저 돈다
      upright = angle - near > this.wide * 0.8 ? near + Math.PI : near,
      wanted = (upright - angle) / left;
    const fastest = help * TURN;
    return clamp(wanted, 0, fastest);
  }

  private meetGull(dt: number, out: Happening[]) {
    if (this.jump.twist !== "gull") return;
    if (this.shove < 0 && this.since >= this.gullAt) {
      this.shove = GULL.span;
      out.push({ type: "gull", side: this.jump.side });
      // 선 채로 맞아도 그때부터 돈다
      this.hasSpun = true;
    }
    if (this.shove <= 0) return;
    const pushed = Math.min(dt, this.shove);
    const rest = this.shove - dt;
    this.shove = Math.max(0, rest);
    this.angle += (-this.jump.side * GULL.push * pushed) / GULL.span;
  }

  private land(out: Happening[]) {
    this.angle += this.owed;
    this.owed = 0;
    const off = offUpright(this.angle),
      { flips } = this;
    if (this.tuck > STRAIGHT && !this.isSaved) {
      this.slip("ball");
      out.push({ type: "ball", lost: flips });
      return;
    }
    if (off > this.wide + GRACE) {
      const isClose = off < this.wide + 9 * DEG;
      this.slip("flop");
      out.push({ type: "flop", lost: flips, isClose });
      return;
    }
    this.enter("under");
    if (flips === 0) {
      out.push({ type: "dry" });
      return;
    }
    this.count(flips, off, out);
  }

  private count(flips: number, off: number, out: Happening[]) {
    const isPerfect = off <= PERFECT,
      hasTube = this.jump.twist === "tube",
      bonus = !isPerfect ? 0 : hasTube ? TUBE_BONUS : PERFECT_BONUS,
      gain = flips + bonus;
    // 도움은 한 번 잘했다고 다 거두지 않는다. 한 번만 틀린 손에는 남지 않는다
    const halved = this.slips / 2;
    this.slips = Math.floor(halved);
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const total = this.score + gain;
    this.score = Math.min(TARGET, total);
    const isHead = halfTurns(this.angle) % 2 !== 0,
      tube = !hasTube ? "none" : isPerfect ? "through" : "stuck";
    out.push({ type: "clean", flips, gain, combo: this.combo, isPerfect, isHead, tube });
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
    this.misses += 1;
    this.slips += 1;
    this.combo = 0;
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

/** 그 각이면 몇 바퀴로 세나: 머리가 아래를 지날 때마다 하나 */
function flipsOf(angle: number): number {
  const turns = halfTurns(angle) / 2,
    whole = Math.ceil(turns);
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

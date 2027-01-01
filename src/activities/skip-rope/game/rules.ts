import type { Rng } from "@/lib/game-kit/random";

import { SKIPS } from "../goal";
import type { Beat, Call } from "./chart";
import { chartOf, FIRST, PAUSE, RISE } from "./chart";
import type { Pass } from "./rope";
import { isHeld, turnAt } from "./rope";

// 줄넘기의 규칙: 줄이 바닥을 칠 때 톡 누르면 넘는다. 한 줄에 한 번만 뛴다 — 때가 아닌 손은 걸린다.
// 걸려도 센 수는 그대로다: 넘어졌다 일어나는 동안과 곰이 다시 "하나 둘"을 세는 동안만 늦는다. 그림을 모른다

/** 줄이 발밑을 지나기 이만큼(초) 앞이 딱 맞는 때다 — 줄이 바닥을 치는 소리가 나는 때 */
export const LEAD = 0.07;
/** 딱 맞는 때에서 벗어나도 되는 시간(초): 딱 · 넘음 · 거푸 걸린 손에게 · 그래도 또 걸린 손에게(여기까지만) */
const PERFECT = 0.045,
  GOOD = 0.12,
  KIND = 0.19,
  KINDEST = 0.23;
/** 이만큼 거푸 걸리면 봐주고, 이만큼 이어 넘으면 다시 제대로 본다 */
const SLIPS = 2,
  STEADY = 4;
/** 넘어졌다 일어나는 시간(초) */
export const DOWN = 1.2;
/** 일어난 뒤 곰이 세기 시작할 때까지 더 뜸을 들이는 가장 긴 시간(초) — 안 보고 누르는 손이 박자를 못 맞춘다 */
const DAWDLE = 0.3;
/** 뜀: 떠 있는 시간(초)과 높이(m) */
const AIR = 0.32,
  HIGH = 0.3;
/** 서 있는 줄 앞의 헛뜀(초) · 내려선 뒤 이만큼(초)은 손을 세지 않는다(두 번 눌린 손) */
const FALSE_HOP = 0.2,
  SETTLE = 0.1;
/** 내려서기 이만큼(초) 앞부터는 다시 뛸 수 있다 */
const EAGER = 0.12;
/** 걸린 뒤 이 안에(초) 누르면 늦은 것이다 */
const SAY = 0.25;
/** 이만큼 넘을 때까지 손 그림이 박자를 보여 준다 */
const LESSON = 3;

/** 끼어든 동료: 고양이 · 부장 곰 */
export interface Guest {
  who: "cat" | "boss";
}

/** 걸린 까닭: 이르게 · 늦게 · 안 뛰었다 */
export type Slip = "early" | "late" | "miss";

/** 일어난 일 */
export type Happening =
  | { type: "start" }
  | { type: "count"; n: number }
  | { type: "beat" }
  | { type: "jump" }
  | { type: "land" }
  | { type: "over"; isPerfect: boolean; combo: number }
  | { type: "caught" }
  | { type: "why"; slip: Slip }
  | { type: "up" }
  | { type: "stage"; call: Call | null; mood: number; guest: Guest | null }
  | { type: "clear" };

/** 한 판 */
export class Round {
  /** 줄의 시각(초) */
  time = 0;
  count = 0;
  combo = 0;
  bestCombo = 0;
  misses = 0;
  /** 시작하기 전: 줄이 혼자 돌고 몸이 저절로 뛰며 하는 법을 보여 준다 */
  isDemo = true;
  /** 넘어져 있는 남은 시간(초) */
  down = 0;
  guest: Guest | null = null;
  /** 앞으로 지날 줄, 지나는 차례 · 막 지나간 줄 */
  passes: Pass[] = [];
  lastPass: Pass | null = null;
  /** 곰이 막 센 수(1·2)와 그때 */
  counted = { n: 0, at: -9 };
  readonly chart: readonly Beat[];
  private readonly guests: Guest[];
  private hop: { at: number; long: number; high: number } | null = null;
  private landed = -9;
  private nextId = 0;
  /** 거푸 걸린 수와 그 뒤 이어 넘은 수 */
  private slips = 0;
  private steady = 0;
  /** 발에 걸린 줄의 바퀴 */
  private stuck = 0;
  /** 까닭을 아직 알리지 않은 걸림의 때 */
  private unsaid: number | null = null;

  constructor(private readonly rng: Rng) {
    this.chart = chartOf(rng);
    const cat: Guest = { who: "cat" },
      boss: Guest = { who: "boss" },
      isCatFirst = rng() < 0.5;
    this.guests = isCatFirst ? [cat, boss] : [boss, cat];
    this.fill();
  }

  get isClear(): boolean {
    return this.count >= SKIPS;
  }

  /** 발의 높이(m) */
  get y(): number {
    const { hop } = this;
    if (!hop) return 0;
    const along = (this.time - hop.at) / hop.long;
    return 4 * hop.high * along * (1 - along);
  }

  /** 오르는 빠르기(m/s) */
  get vy(): number {
    const { hop } = this;
    if (!hop) return 0;
    const along = (this.time - hop.at) / hop.long;
    return (4 * hop.high * (1 - 2 * along)) / hop.long;
  }

  /** 줄이 돈 바퀴 */
  get turn(): number {
    if (this.down > 0) return this.stuck;
    const [next] = this.passes;
    return next ? turnAt(next, this.time) : this.stuck;
  }

  /** 줄이 머리 위에 서 있다 — 곰이 세는 중이다 */
  get isHolding(): boolean {
    const [next] = this.passes;
    return this.down <= 0 && next !== undefined && isHeld(next, this.time);
  }

  /** 딱 맞는 때까지 남은 시간(초). 줄이 서 있거나 넘어져 있으면 null */
  get until(): number | null {
    const [next] = this.passes;
    if (!next || this.down > 0 || isHeld(next, this.time)) return null;
    return next.at - LEAD - this.time;
  }

  /** 손 그림이 박자를 보여 줄 때다: 배우는 처음과 거푸 걸린 뒤 */
  get isCoached(): boolean {
    return this.isDemo || this.count < LESSON || this.slips >= SLIPS;
  }

  /** 마지막 구간에 들어섰다 */
  get isFinal(): boolean {
    return this.chart[this.count]?.isFinal ?? true;
  }

  /** 첫 손짓: 곰이 줄을 머리 위에 세우고 "하나 둘"을 센다 */
  start(): Happening[] {
    if (!this.isDemo) return [];
    this.isDemo = false;
    const now = this.turn,
      top = Math.floor(now) + 0.5;
    this.passes = [];
    this.hold(now, top, RISE);
    this.fill();
    return [{ type: "start" }];
  }

  /** 톡 눌렀다 */
  tap(): Happening[] {
    if (this.isDemo || this.isClear) return [];
    if (this.down > 0) return this.excuse();
    const { time, hop } = this,
      [next] = this.passes,
      // 내려서기 바로 앞의 손은 받는다 — 빠른 줄에서는 내려서자마자 다시 뛴다
      isUp = hop !== null && time < hop.at + hop.long - EAGER;
    if (isUp || next.tap) return [];
    if (isHeld(next, time)) {
      if (hop) return [];
      // 줄이 아직 서 있다: 제자리에서 헛뛸 뿐이다 — 세는 박자에 맞춰 누르는 손을 벌하지 않는다
      this.leap(FALSE_HOP);
      return [{ type: "jump" }];
    }
    const off = time - next.at + LEAD;
    if (off < -this.wide) {
      // 막 내려선 손이 한 번 더 눌린 것은 세지 않는다
      if (hop || time - this.landed < SETTLE) return [];
      // 너무 일찍 뛰었다: 줄이 오기 전에 내려서고, 다시 뛰지 못한 채 걸린다
      const room = next.at - time - 0.03,
        short = Math.min(AIR, room),
        long = Math.max(0.12, short);
      next.tap = "early";
      this.leap(long);
      return [{ type: "jump" }];
    }
    next.tap = "hit";
    next.off = off;
    this.leap(AIR);
    const out: Happening[] = [{ type: "jump" }];
    if (time >= next.at) this.over(next, out);
    return out;
  }

  /** dt 초를 보낸다 */
  advance(dt: number): Happening[] {
    if (this.isClear) return [];
    const out: Happening[] = [];
    this.time += dt;
    const { hop } = this;
    if (hop && this.time >= hop.at + hop.long) {
      this.hop = null;
      this.landed = this.time;
      out.push({ type: "land" });
    }
    if (this.down > 0) {
      this.recover(dt, out);
      return out;
    }
    const [next] = this.passes;
    this.sound(next, out);
    this.judge(next, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  private get wide(): number {
    if (this.slips < SLIPS) return GOOD;
    return this.slips < SLIPS * 2 ? KIND : KINDEST;
  }

  // 곰이 세는 소리와 줄이 바닥을 치는 소리
  private sound(next: Pass, out: Happening[]) {
    const { time } = this;
    while (next.isCounted && next.ticks < 2 && time >= next.at - (2 - next.ticks) * next.period) {
      next.ticks += 1;
      this.counted = { n: next.ticks, at: time };
      out.push({ type: "count", n: next.ticks });
    }
    if (next.isStruck || time < next.at - LEAD) return;
    next.isStruck = true;
    out.push({ type: "beat" });
    if (!this.isDemo) return;
    this.leap(AIR);
    out.push({ type: "jump" });
  }

  private judge(next: Pass, out: Happening[]) {
    const { time } = this;
    if (this.isDemo) {
      if (time < next.at) return;
      this.passes.shift();
      this.lastPass = next;
      this.fill();
      return;
    }
    if (next.tap === null) {
      if (time >= next.at - LEAD + this.wide) this.caught(next, null, out);
      return;
    }
    if (time < next.at) return;
    if (next.tap === "hit") this.over(next, out);
    else this.caught(next, "early", out);
  }

  private over(next: Pass, out: Happening[]) {
    this.passes.shift();
    this.lastPass = next;
    this.count += 1;
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.steady += 1;
    if (this.steady >= STEADY) this.slips = 0;
    const isPerfect = Math.abs(next.off) <= PERFECT;
    out.push({ type: "over", isPerfect, combo: this.combo });
    if (this.isClear) {
      out.push({ type: "clear" });
      return;
    }
    this.fill();
    const beat = this.chart[this.count],
      before = this.chart[this.count - 1];
    if (!beat.call && !beat.hasGuest && beat.mood === before.mood) return;
    if (beat.hasGuest) this.guest = this.guests.shift() ?? this.guest;
    const guest = beat.hasGuest ? this.guest : null;
    out.push({ type: "stage", call: beat.call, mood: beat.mood, guest });
  }

  // 걸렸다: 이어 온 수만 끊긴다. 센 수는 그대로다
  private caught(next: Pass, slip: Slip | null, out: Happening[]) {
    this.misses += 1;
    this.slips += 1;
    this.steady = 0;
    this.combo = 0;
    this.down = DOWN;
    this.stuck = next.turn;
    this.hop = null;
    this.passes = [];
    out.push({ type: "caught" });
    if (slip) out.push({ type: "why", slip });
    else this.unsaid = this.time;
  }

  // 넘어진 바로 뒤에 누른 손은 늦은 것이다
  private excuse(): Happening[] {
    if (this.unsaid === null) return [];
    this.unsaid = null;
    return [{ type: "why", slip: "late" }];
  }

  private recover(dt: number, out: Happening[]) {
    if (this.unsaid !== null && this.time - this.unsaid >= SAY) {
      this.unsaid = null;
      out.push({ type: "why", slip: "miss" });
    }
    this.down -= dt;
    if (this.down > 0) return;
    this.down = 0;
    // 걸린 줄은 온 길로 머리 위까지 되돌아갔다가 다시 내려온다
    const { stuck } = this,
      top = stuck - 0.5,
      lead = RISE + this.rng() * DAWDLE;
    this.hold(stuck, top, lead);
    this.fill();
    out.push({ type: "up" });
  }

  // 머리 위에 세웠다가 "하나 둘" 뒤에 내려오는 줄을 놓는다
  private hold(start: number, top: number, lead: number) {
    const { period } = this.chart[this.count],
      at = this.time + lead + period * 2,
      turn = top + 0.5;
    this.push({ period, isCounted: true, from: this.time, start, at, turn, rise: RISE });
  }

  // 앞으로 지날 줄을 셋까지 놓아 둔다
  private fill() {
    while (this.passes.length < 3) {
      const at = this.count + this.passes.length,
        beat = this.isDemo ? DEMO : this.chart[at],
        last = this.passes.at(-1) ?? this.lastPass;
      if (!beat) return;
      const from = last?.at ?? 0,
        start = last?.turn ?? 0,
        { period } = beat,
        base = { period, from, start, turn: start + 1 };
      if (beat.isCounted && last) {
        // 돌던 줄이 머리 위에 멈춰 선다
        const rise = last.period / 2,
          held = from + rise + PAUSE + period * 2;
        this.push({ ...base, isCounted: true, at: held, rise });
      } else {
        const at = from + period;
        this.push({ ...base, isCounted: false, at, rise: 0 });
      }
    }
  }

  private push(pass: Omit<Pass, "id" | "ticks" | "isStruck" | "tap" | "off">) {
    this.passes.push({ ...pass, id: this.nextId, ticks: 0, isStruck: false, tap: null, off: 0 });
    this.nextId += 1;
  }

  private leap(long: number) {
    const share = long / AIR;
    this.hop = { at: this.time, long, high: HIGH * share * share };
  }
}

/* ─── 내부 ─────────────────────────── */

/** 시작하기 전에 혼자 도는 줄 */
const DEMO: Beat = {
  period: FIRST,
  isCounted: false,
  call: null,
  mood: 0,
  hasGuest: false,
  isFinal: false,
};

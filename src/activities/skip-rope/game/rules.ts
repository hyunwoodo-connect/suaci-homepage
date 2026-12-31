import type { Rng } from "@/lib/game-kit/random";

import { SKIPS } from "../goal";
import { Body } from "./body";
import type { Beat, Trick } from "./bundles";
import { layBeat, OPENING, Program } from "./bundles";
import type { Pass } from "./rope";
import { fallOf, raiseAt, turnAt } from "./rope";

// 줄넘기의 규칙: 줄이 지나는 때마다 발이 떠 있나(머리 높이면 엎드려 있나) 본다. 그림을 모른다

/** 판이 바뀌는 수 */
export const STAGES = [0, 9, 17, 27] as const;
/** 걸려도 이 아래로는 깎이지 않는 수 */
const SAFE = [0, 5, 9, 12, 15, 17, 20, 23, 25, 27, 30, 33, 36, 39, 42] as const;
/** 마지막 일곱: 이만큼 넘으면 톡·꾹·밀기가 섞여 점점 빨라진다 */
const LAST = SKIPS - 7;
/** 줄이 발밑을 지나는 앞뒤의 시간(초)과 그동안 떠 있어야 하는 높이(m) */
export const SWEEP = 0.055;
const CLEAR = 0.09,
  /** 거듭 걸린 사람에게는 이만큼만 */
  KIND = 0.04;
/** 줄보다 이만큼 먼저 손짓하면 딱 맞다 · 그 앞뒤로 봐주는 시간(초) */
export const LEAD = 0.2;
const PERFECT = 0.042;
/** 걸리면 깎이는 수 · 이만큼 넘을 때까지는 배우는 중이라 깎지 않는다 */
const LOST = 3,
  NOVICE = 8;
/** 줄에 맞는 손짓 */
export type Need = "tap" | "hold" | "duck";
/** 걸린 까닭: 이르게 또는 늦게 했다, 아니면 손짓이 달랐다(맞는 손짓) */
export type Slip = "early" | "late" | Need;
/** 발이 걸려 넘어졌다 일어나는 시간 · 머리를 맞고 정신 차리는 시간(초) */
export const DOWN = { trip: 1.4, bonk: 1.1 } as const;
/** 이만큼 앞까지 줄을 미리 돌려 둔다(초) */
const AHEAD = 2.4;
/** 기다리는 줄이 멈춰 있는 때: 지나기 이만큼 앞 */
const HOVER = 0.24;

/** 끼어든 동료: 고양이 · 부장 곰 */
export interface Guest {
  who: "cat" | "boss";
}

/** 일어난 일 */
export type Happening =
  | { type: "jump" }
  | { type: "land"; isHard: boolean }
  | { type: "duck" }
  | { type: "over"; pass: Pass; isPerfect: boolean; combo: number }
  | { type: "caught"; pass: Pass; lost: number; slip: Slip }
  | { type: "up" }
  | { type: "wait"; pass: Pass }
  | { type: "learned" }
  | { type: "trick"; trick: Trick }
  | { type: "stage"; stage: number; guest: Guest | null }
  | { type: "last" }
  | { type: "clear" };

/** 줄 하나의 지금: 바퀴, 머리 높이로 도는 정도, 보이는 정도 */
export interface RopeState {
  turn: number;
  raise: number;
  show: number;
}

/** 한 판 */
export class Round {
  readonly body = new Body();
  /** 줄의 시각(초) — 기다리는 줄과 넘어진 동안에는 멈춘다 */
  time = 0;
  count = 0;
  combo = 0;
  bestCombo = 0;
  misses = 0;
  /** 마지막 일곱에 들어섰다 */
  isLast = false;
  stage = 0;
  /** 넘어져 있는 남은 시간(초)과 까닭 */
  down = 0;
  caughtBy: Pass["kind"] = "low";
  /** 기다리는 줄 */
  waiting: Pass | null = null;
  guest: Guest | null = null;
  /** 막 지나간 줄 */
  lastPass: Pass | null = null;
  /** 앞으로 지날 줄, 지나는 차례 */
  passes: Pass[] = [];
  private readonly program: Program;
  private pressedAt = -9;
  private duckedAt = -9;
  private nextId = 0;
  private tail = { at: 0, turn: 0, isDouble: false };
  private otherTail: { at: number; turn: number } | null = null;
  private wasHigh = false;
  /** 거푸 걸린 수 — 넷을 이어 넘으면 잊는다 */
  private slips = 0;
  private stuck: Pass | null = null;
  private lastPerfect = false;
  /** 앞의 줄이 지난 때 — 그 뒤의 손짓만 이번 줄의 것이다 */
  private since = -9;

  private readonly guests: Guest[];

  constructor(rng: Rng) {
    this.program = new Program(rng);
    const cat: Guest = { who: "cat" },
      boss: Guest = { who: "boss" },
      isCatFirst = rng() < 0.5;
    this.guests = isCatFirst ? [cat, boss] : [boss, cat];
    // 처음 세 줄은 발 앞에서 기다린다
    const first: Beat = { gap: 1.1, type: "low", isLesson: true },
      opening = Array.from({ length: OPENING }, () => first);
    this.lay(opening);
    this.time = this.passes[0].at - HOVER;
    this.waiting = this.passes[0];
    this.fill();
  }

  get isClear(): boolean {
    return this.count >= SKIPS;
  }

  /** 누른다 */
  press(): Happening[] {
    if (this.down > 0 || this.isClear) return [];
    const { waiting } = this,
      isJumping = this.body.press(),
      out: Happening[] = isJumping ? [{ type: "jump" }] : [];
    if (isJumping) this.pressedAt = this.time;
    if (isJumping && waiting?.kind === "low") {
      const gone = this.go(waiting);
      out.push(...gone);
    }
    return out;
  }

  release() {
    this.body.release();
  }

  /** 아래로 밀었다 */
  duck(): Happening[] {
    if (this.down > 0 || this.isClear || !this.body.duck()) return [];
    this.duckedAt = this.time;
    const { waiting } = this,
      out: Happening[] = [{ type: "duck" }];
    if (waiting?.kind === "high") {
      const gone = this.go(waiting);
      out.push(...gone);
    }
    return out;
  }

  /** dt 초를 보낸다 */
  advance(dt: number): Happening[] {
    if (this.isClear) return [];
    if (this.down > 0) return this.recover(dt);
    const out: Happening[] = [],
      wasReady = this.body.isGrounded,
      isHard = this.body.isLatched;
    if (this.body.advance(dt) === "land") out.push({ type: "land", isHard });
    // 미리 누른 것이 내려오자마자 뛰었다
    if (wasReady && !this.body.isGrounded) {
      this.pressedAt = this.time;
      out.push({ type: "jump" });
      const { waiting } = this;
      if (waiting?.kind === "low") {
        const gone = this.go(waiting);
        out.push(...gone);
      }
    }
    if (this.waiting) return out;
    this.time += dt;
    const next = this.passes[0];
    const trick = next.kind === "high" ? "high" : "double",
      isKnown = next.kind === "low" && !next.double ? false : this.program.knows(trick),
      isNew = next.isLesson && !isKnown;
    if (isNew && this.time >= next.at - HOVER) {
      this.time = next.at - HOVER;
      this.waiting = next;
      out.push({ type: "wait", pass: next });
      return out;
    }
    this.sweep(next, out);
    this.fill();
    return out;
  }

  /** 줄의 지금 모습 */
  ropeAt(rope: 0 | 1): RopeState {
    const { time, stuck } = this,
      pass = this.passes.find((one) => one.rope === rope);
    if (rope === 0) {
      if (!pass) return { turn: this.tail.turn, raise: 0, show: 1 };
      const raise = stuck ? (stuck.kind === "high" ? 1 : 0) : raiseAt(pass, this.wasHigh, time);
      return { turn: turnAt(pass, time), raise, show: 1 };
    }
    if (pass && time > pass.from - 0.45) {
      const isNew = pass.start % 1 !== 0,
        shown = (time - pass.from + 0.45) / 0.4,
        show = isNew ? Math.min(1, shown) : 1;
      return { turn: turnAt(pass, time), raise: 0, show };
    }
    // 다 넘은 둘째 줄은 머리 위로 올라가 사라진다
    const last = this.otherTail;
    if (!last) return { turn: 0.5, raise: 0, show: 0 };
    const gone = (time - last.at) / 0.5,
      up = share(gone),
      fading = 1 - (gone - 1) / 0.4,
      show = share(fading);
    return { turn: last.turn + up * 0.5, raise: 0, show };
  }

  /** 지금 볼 줄까지 남은 정도(1 = 아직, 0 = 지금!). 없으면 null */
  cue(): { pass: Pass; left: number } | null {
    if (this.down > 0) return null;
    const pass = this.passes.find((one) => one.double !== "second");
    if (!pass) return null;
    if (this.waiting) return { pass, left: 0 };
    const fall = fallOf(pass) - LEAD + 0.12,
      most = Math.min(0.55, fall),
      span = Math.max(0.26, most),
      left = (pass.at - LEAD - this.time) / span;
    return { pass, left };
  }

  /* ─── 내부 ─────────────────────────── */

  private go(pass: Pass): Happening[] {
    this.waiting = null;
    pass.isLesson = false;
    // 기다리던 줄은 손짓에 딱 맞게 지난다
    this.time = pass.at - LEAD;
    this.pressedAt = this.time;
    this.duckedAt = this.time;
    return [{ type: "learned" }];
  }

  // 줄이 발밑을 지나는 동안 내내 떠 있어야 한다. 머리 높이면 내내 엎드려 있어야 한다
  private sweep(pass: Pass, out: Happening[]) {
    const isEasy = this.slips >= 2,
      wide = isEasy ? SWEEP * 0.6 : SWEEP;
    if (this.time < pass.at - wide) return;
    const { body } = this,
      least = isEasy ? KIND : CLEAR,
      isOver = pass.kind === "low" ? body.y >= least : body.ducked >= 0;
    if (!isOver) {
      this.caught(pass, out);
      return;
    }
    if (this.time < pass.at + wide) return;
    this.passes.shift();
    if (pass.double !== "second") this.lastPass = pass;
    this.wasHigh = pass.rope === 0 ? pass.kind === "high" : this.wasHigh;
    if (pass.rope === 1) this.otherTail = { at: pass.at, turn: pass.turn };
    body.cleared += 1;
    const from = pass.kind === "low" ? this.pressedAt : this.duckedAt,
      late = from - pass.at + LEAD,
      off = Math.abs(late),
      isSecond = pass.double === "second",
      isPerfect = isSecond ? this.lastPerfect : off <= PERFECT;
    this.lastPerfect = isPerfect;
    this.since = pass.at;
    this.count += 1;
    this.combo += 1;
    if (this.combo >= 4) this.slips = 0;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (isSecond) this.program.learn("double");
    if (pass.kind === "high") this.program.learn("high");
    out.push({ type: "over", pass, isPerfect, combo: this.combo });
    if (this.isClear) {
      out.push({ type: "clear" });
      return;
    }
    if (this.count >= LAST && !this.isLast) {
      this.isLast = true;
      this.cutShort();
      out.push({ type: "last" });
    }
    const isUp = this.stage < STAGES.length - 1 && this.count >= STAGES[this.stage + 1];
    if (!isUp) return;
    this.stage += 1;
    if (!this.isLast) this.cutShort();
    if (this.stage >= 2) this.guest = this.guests[this.stage - 2];
    out.push({ type: "stage", stage: this.stage, guest: this.guest });
  }

  // 걸렸다: 이어 온 수가 끊기고 몇 개를 잃는다. 이미 지나온 판 아래로는 내려가지 않는다
  private caught(pass: Pass, out: Happening[]) {
    const least = SAFE.findLast((one) => one <= this.count) ?? 0,
      isNovice = this.count < NOVICE,
      wanted = isNovice ? this.count : this.count - LOST,
      left = Math.max(least, wanted),
      lost = this.count - left;
    this.count = left;
    this.combo = 0;
    this.misses += 1;
    this.slips += 1;
    this.caughtBy = pass.kind;
    this.down = pass.kind === "low" ? DOWN.trip : DOWN.bonk;
    this.stuck = pass;
    const slip = this.slipOf(pass);
    this.body.drop();
    out.push({ type: "caught", pass, lost, slip });
  }

  // 이번 줄에 한 손짓이 달랐나, 이르렀나 늦었나
  private slipOf(pass: Pass): Slip {
    const { pressedAt, duckedAt, since } = this;
    // 둘째 줄에 걸렸다 = 짧게 뛰었다
    if (pass.double === "second") return "hold";
    const isHigh = pass.kind === "high",
      right = isHigh ? duckedAt : pressedAt,
      other = isHigh ? pressedAt : duckedAt;
    if (other > since && other > right) return isHigh ? "duck" : pass.double ? "hold" : "tap";
    return right > since && right < pass.at - LEAD ? "early" : "late";
  }

  // 새 판에 들어서면 아직 돌기 시작하지 않은 줄을 거둔다 — 새 묶음이 바로 온다
  private cutShort() {
    this.program.recall();
    const { time, lastPass } = this,
      turning = this.passes.filter((one) => one.double !== "second" && one.from < time - 0.1),
      kept = turning.map((one) => one.id + 1);
    // 이미 넘은 첫 줄의 짝, 남긴 첫 줄의 짝은 함께 남긴다
    const pairs = this.passes.filter(
      (one) => one.double === "second" && (one.at < time + 0.45 || kept.includes(one.id)),
    );
    this.passes = [...turning, ...pairs];
    const end = turning.at(-1) ?? lastPass;
    if (end) this.tail = { at: end.at, turn: end.turn, isDouble: end.double !== null };
  }

  private recover(dt: number): Happening[] {
    this.down -= dt;
    if (this.down > 0) return [];
    this.down = 0;
    const { stuck } = this,
      isSecond = stuck?.rope === 1,
      // 걸린 줄은 발 앞에서 되감아 온다. 둘째 줄에 걸렸으면 첫 줄은 이미 뒤로 넘어가 있다
      now = this.ropeAt(0).turn,
      turn = isSecond ? this.tail.turn : (stuck?.turn ?? now);
    this.stuck = null;
    this.lastPass = null;
    this.since = this.time;
    this.passes = [];
    this.otherTail = null;
    const [first, ...rest] = this.program.breath(this.stage, this.slips);
    const at = this.time + first.gap;
    const back: Pass = {
      id: this.nextId,
      rope: 0,
      kind: "low",
      shape: isSecond ? "swing" : "wind",
      from: this.time,
      start: now,
      at,
      turn: isSecond ? Math.ceil(now) : turn,
      double: null,
      isLesson: false,
    };
    this.nextId += 1;
    this.passes.push(back);
    this.tail = { at, turn: back.turn, isDouble: false };
    this.wasHigh = this.caughtBy === "high";
    if (!this.isLast) this.lay(rest);
    this.fill();
    return [{ type: "up" }];
  }

  private fill() {
    while (this.tail.at - this.time < AHEAD) {
      const left = SKIPS - this.count - this.passes.length,
        beats = this.isLast ? this.program.finale(left) : this.program.next(this.stage).beats;
      this.lay(beats);
    }
  }

  private lay(beats: readonly Beat[]) {
    for (const beat of beats) {
      const other = this.passes.findLast((one) => one.rope === 1) ?? this.otherTail,
        from = other ? { at: other.at, turn: other.turn } : null,
        laid = layBeat(beat, this.tail, from, this.nextId),
        [first] = laid;
      this.nextId += laid.length;
      this.tail = { at: first.at, turn: first.turn, isDouble: beat.type === "double" };
      this.passes.push(...laid);
    }
    this.passes.sort((a, b) => a.at - b.at);
  }
}

/* ─── 내부 ─────────────────────────── */

function share(value: number): number {
  const capped = Math.min(1, value);
  return Math.max(0, capped);
}

import type { Rng } from "@/lib/game-kit/random";

import type { Course, Spot } from "./course";
import { layRound } from "./course";
import type { What } from "./ground";
import { BALL, bareOf, Ground } from "./ground";
import type { Ear, Mercy, Mote } from "./roll";
import { roll, ROLL, rollOut, settle, SINK, speedOf, STILL, TICK } from "./roll";

// 아홉 홀을 도는 한 판의 규칙. 화면을 모른다. 바닥은 ground, 구르는 셈은 roll 이 한다

/** 다음 홀로 날아가는 · 구멍에 빠지는 · 물에서 돌아오는 · 도장에 눌린 시간(초) */
export const TIMES = { fly: 1.15, sink: 0.45, splash: 1.35, flat: 1.05 } as const;
/** 공이 서고 이 안(초)에 나간 샷은 보지 않고 친 것이다 */
const HASTE = 0.35;
/** 이보다 오래(초) 도는 손에는 남은 구멍이 점점 너그럽다 */
const LONG = 62;
/** 아주 긴 판으로 치는 때(초) */
const SPENT = 95;
/** 한 홀에서 이만큼 놓치고 또 물에 빠진 공은 구멍 앞에 내려 준다: 물가 홀에서 빠지기만 되풀이하지 않는다 */
const STUCK = 9;
/** 점선: 튕긴 뒤로 보이는 길이 · 튕기기 전이 짧아도 이만큼은 보인다(m) */
const TAIL = 0.95,
  SEEN = 2;
/** 첫 손님을 위한 첫 홀의 너그러운 구멍 */
const WELCOME = 2.2;
/** 아무리 너그러워도 공의 가운데가 구멍 안에 있어야 들어간다(m): 옆을 지나는 공은 안 들어간다 */
const RIM = 0.9;

/** 일어난 일 */
export type Happening =
  | { type: "shot"; power: number }
  | { type: "bump"; what: What; speed: number; x: number; y: number }
  | { type: "paper" }
  | { type: "lip" }
  | { type: "splash"; x: number; y: number }
  | { type: "back" }
  | { type: "stamped" }
  | { type: "stop"; isMiss: boolean }
  | { type: "sink"; isGood: boolean; combo: number; strokes: number }
  | { type: "arrive"; hole: number }
  | { type: "drop" }
  | { type: "clear" };

/** 점선의 한 점. isSure: 움직이는 것에 막힐 수 있는 데를 아직 지나지 않았다 */
export interface Dot {
  x: number;
  y: number;
  isSure: boolean;
}

/** 공의 지금 상태: 날아옴 · 섬 · 구름 · 찍힘 · 풍덩 · 들어감 · 다 돎 */
export type Phase = "fly" | "rest" | "roll" | "flat" | "splash" | "sink" | "done";

/** 아홉 홀을 도는 한 판 */
export class Links {
  readonly courses: readonly Course[];
  ground: Ground;
  hole = 0;
  phase: Phase = "rest";
  /** 이 판이 흐른 시간 · 이 홀의 시간 · 지금 상태에 든 시간(초) */
  time = 0;
  clock = 0;
  since = 0;
  strokes = 0;
  /** 이 홀에서 잘못 친 수 */
  slips = 0;
  misses = 0;
  /** 이 홀에서 도장에 찍힌 수 */
  private presses = 0;
  combo = 0;
  bestCombo = 0;
  readonly ball: Mote = { x: 0, y: 0, vx: 0, vy: 0 };
  /** 굴러가는 동안 미리 쳐 둔 샷 */
  queued: { angle: number; power: number } | null = null;
  /** 친 자리 — 물에 빠지면 여기로 돌아온다 */
  private from: Spot = [0, 0];
  /** 친 공이 아직 구르는 중인가(떠밀린 것과 가린다) */
  private isStruck = false;
  private isHasty = false;
  /** 난간이 떨어진 뒤의 바닥(아직 안 떨어졌을 때만) */
  private bare: Ground | null = null;
  private isOver = false;
  private wasInPaper = false;
  private readonly shifts: readonly number[];

  constructor(rng: Rng, courses?: readonly Course[]) {
    this.courses = courses ?? layRound(rng);
    this.shifts = this.courses.map(() => rng() * 7);
    this.ground = new Ground(this.courses[0], this.shifts[0]);
    this.bare = bareOf(this.ground);
    this.place(this.course.tee);
  }

  get course(): Course {
    return this.courses[this.hole];
  }
  get isClear(): boolean {
    return this.phase === "done";
  }
  get holed(): number {
    return this.phase === "done" ? this.courses.length : this.hole;
  }
  get speed(): number {
    return Math.hypot(this.ball.vx, this.ball.vy);
  }
  /** 공에서 구멍까지(m) */
  toCup(): number {
    const [x, y] = this.course.cup,
      dx = x - this.ball.x,
      dy = y - this.ball.y;
    return Math.hypot(dx, dy);
  }
  /** i 번째 홀의 바닥(그림이 미리 세운다) */
  groundOf(i: number): Ground {
    return i === this.hole ? this.ground : new Ground(this.courses[i], this.shifts[i]);
  }

  /** 첫 홀과, 같은 홀에서 여러 번 놓친 손에는 구멍이 너그럽다 */
  get mercy(): Mercy {
    return this.mercyFor(this.isHasty);
  }

  private mercyFor(isHasty: boolean): Mercy {
    // 이 홀에서 놓친 만큼, 그리고 오래 도는 손은 갈수록 돕는다
    const here = isHasty ? 0 : Math.max(this.slips, this.presses),
      again = here - 1,
      late = this.time - LONG,
      earned = Math.max(0, again) + Math.max(0, late) / 6,
      helped = Math.min(6, earned),
      // 아주 긴 판은 마저 끝나게 더 끌어당긴다(보통 손은 여기까지 오지 않는다)
      over = this.time - SPENT,
      spent = Math.max(0, over) / 4,
      pulled = isHasty ? 0 : Math.min(7, spent),
      warm = this.hole === 0 ? WELCOME : 0,
      wider = SINK.near + helped * 0.2;
    return {
      near: Math.min(RIM, wider),
      speed: SINK.speed + (helped + pulled) * 1.5 + warm,
      reach: (helped + pulled) * 0.5,
    };
  }

  /** 친다. 아직 구르고 있으면 서자마자 나간다. angle: y 축(앞)에서 오른쪽으로 잰 라디안, power 0..1 */
  shoot(angle: number, power: number): Happening[] {
    if (this.phase === "done") return [];
    if (this.phase !== "rest") {
      // 구멍에 들어간 뒤의 손은 다음 홀의 샷이다. 그 전에 친 것은 들어가는 순간 버린다
      this.queued = { angle, power };
      return [];
    }
    const isHasty = this.wouldRush(),
      speed = speedOf(power);
    this.ball.vx = Math.sin(angle) * speed;
    this.ball.vy = Math.cos(angle) * speed;
    this.from = [this.ball.x, this.ball.y];
    this.strokes += 1;
    this.isStruck = true;
    // 서자마자 나간 샷은 겨눈 것이 아니다: 마구 치는 손은 돕지 않는다
    this.isHasty = isHasty;
    this.turn("roll");
    return [{ type: "shot", power }];
  }

  // 지금 놓으면 공이 서자마자 나간 샷이 되나
  private wouldRush(): boolean {
    if (this.hole === 0 || this.strokes === 0) return false;
    return this.phase !== "rest" || this.since < HASTE;
  }

  /** 점선: 첫 튕김(과 그 뒤 조금)까지 굴려 본 길. 놓친 만큼 한 번씩 더 보여 준다 */
  preview(angle: number, power: number, gap = 0.34): Dot[] {
    const start = this.restSpot(),
      dots: Dot[] = [];
    if (!start) return dots;
    const speed = speedOf(power),
      ball = { ...start, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed },
      isHasty = this.wouldRush(),
      // 구르는 동안 미리 겨누는 샷은 난간이 떨어진 뒤에 나간다
      ground = this.strokes > 0 && this.bare ? this.bare : this.ground,
      mercy = this.mercyFor(isHasty),
      pairs = this.slips / 2,
      more = Math.floor(pairs),
      bounces = 1 + Math.min(2, more);
    let count = 0,
      tail = TAIL,
      far = 0,
      next = BALL + 0.16,
      isSure = true;
    const ear: Ear = {
      bump: () => {
        // 벽 옆에서 치면 튕기기 전이 짧다: 짧은 만큼 튕긴 뒤를 더 보여 준다
        const missing = SEEN - far;
        if (count === 0) tail += Math.max(0, missing);
        count += 1;
      },
    };
    for (let t = 0; t < 4; t += TICK) {
      const { x, y } = ball,
        what = roll(ground, ball, TICK, mercy, undefined, ear),
        dx = ball.x - x,
        dy = ball.y - y,
        step = Math.hypot(dx, dy);
      far += step;
      if (count >= bounces) tail -= step;
      if (isSure && ground.isBusy(ball.x, ball.y)) isSure = false;
      if (far >= next) {
        next += gap;
        dots.push({ x: ball.x, y: ball.y, isSure });
      }
      if (tail < 0 || what === "sink" || what === "out" || what === "still") break;
    }
    return dots;
  }

  /** 지금 구르는 공이 설 자리(들어가거나 빠지면 없다). 미리 당기는 손의 점선이 여기서 나간다 */
  restSpot(): { x: number; y: number } | null {
    const { phase, ball, from } = this;
    if (phase === "rest") return { x: ball.x, y: ball.y };
    if (phase === "fly") return { x: this.course.tee[0], y: this.course.tee[1] };
    if (phase === "splash") return { x: from[0], y: from[1] };
    if (phase !== "roll") return null;
    const { end, x, y } = rollOut(this.ground, ball, this.mercy, this.clock);
    return end === "still" ? { x, y } : null;
  }

  advance(dt: number): Happening[] {
    const out: Happening[] = [];
    if (this.phase === "done") return out;
    this.time += dt;
    this.clock += dt;
    this.since += dt;
    const { phase, since } = this;
    if (phase === "fly" && since >= TIMES.fly) {
      this.place(this.course.tee);
      this.turn("rest");
      out.push({ type: "stop", isMiss: false });
    } else if (phase === "sink" && since >= TIMES.sink) {
      this.leave(out);
    } else if (phase === "flat" && since >= TIMES.flat) {
      // 두 번 찍힌 홀의 도장은 그만 찍는다: 한 홀에 갇히지 않는다
      if (this.presses >= 2) this.ground.isWeary = true;
      this.turn("roll");
    } else if (phase === "splash" && since >= TIMES.splash) {
      this.place(this.from);
      this.turn("rest");
      out.push({ type: "back" });
      this.drop(out);
    } else if (phase === "roll" || phase === "rest") this.run(dt, out);
    if (this.phase === "rest" && this.queued) {
      const { angle, power } = this.queued;
      this.queued = null;
      const fired = this.shoot(angle, power);
      out.push(...fired);
    }
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  private turn(phase: Phase) {
    this.phase = phase;
    this.since = 0;
    this.isOver = false;
  }

  private place([x, y]: Spot) {
    Object.assign(this.ball, { x, y, vx: 0, vy: 0 });
  }

  private run(dt: number, out: Happening[]) {
    const { ball, ground, phase } = this;
    let isStamped = false;
    const ear: Ear = {
      bump: (what, speed, x, y) => void out.push({ type: "bump", what, speed, x, y }),
      stamped: () => void (isStamped = true),
    };
    if (phase === "rest") {
      // 서 있는 공도 서랍과 의자에는 떠밀린다
      const from: Spot = [ball.x, ball.y];
      settle(ground, ball, from, this.clock, ear);
      if (isStamped) return this.press(out);
      if (this.speed > STILL) this.turn("roll");
      return;
    }
    const what = roll(ground, ball, dt, this.mercy, this.clock, ear);
    if (isStamped) return this.press(out);
    const isInPaper = (this.course.shreds ?? []).some(
      ({ at, half }) => ((ball.x - at[0]) / half[0]) ** 2 + ((ball.y - at[1]) / half[1]) ** 2 < 1,
    );
    if (isInPaper && !this.wasInPaper) out.push({ type: "paper" });
    this.wasInPaper = isInPaper;
    if (what === "sink") return this.sink(out);
    // 구멍을 다 넘어간 뒤에 알린다: 넘다가 빠진 것은 들어간 것이다
    if (this.isOver && what !== "over") out.push({ type: "lip" });
    this.isOver = what === "over";
    if (what === "out") {
      this.slip();
      out.push({ type: "splash", x: ball.x, y: ball.y });
      // 친 자리가 도장이나 의자 밑이면 그 옆에 내린다: 내려앉다가 부딪지 않는다
      this.from =
        this.slips < STUCK ? this.ground.calmNear(this.from) : this.ground.dropZone(this.from);
      this.turn("splash");
      return;
    }
    // 미는 힘들이 비겨 끝없이 떠는 공도 이때는 선다
    if (what !== "still" && this.since < ROLL) return;
    ball.vx = 0;
    ball.vy = 0;
    // 서랍에 떠밀려 굴렀다 선 것은 잘못 친 것이 아니다
    const isMiss = this.isStruck && this.strokes >= this.course.par;
    this.isStruck = false;
    if (isMiss) this.slip();
    this.turn("rest");
    out.push({ type: "stop", isMiss });
    this.drop(out);
  }

  // 마지막 홀: 첫 공이 서면 난간이 떨어져 나간다. 그 뒤로는 튕길 벽이 없다
  private drop(out: Happening[]) {
    if (!this.bare || this.strokes === 0) return;
    this.ground = this.bare;
    this.bare = null;
    out.push({ type: "drop" });
  }

  private slip() {
    this.slips += 1;
    this.misses += 1;
    this.combo = 0;
  }

  // 도장에 찍혔다: 납작해졌다가 옆으로 튀어나온다
  private press(out: Happening[]) {
    const { ball } = this;
    let side = Math.sign(ball.vx) || (ball.x > 0 ? -1 : 1);
    const stamp = (this.course.stamps ?? []).find(
      ({ at, r }) => Math.hypot(ball.x - at[0], ball.y - at[1]) < r + BALL,
    );
    // 가까운 벽 쪽으로는 튀지 않는다
    if (stamp) side = stamp.at[0] > 0.3 ? -1 : stamp.at[0] < -0.3 ? 1 : side;
    this.presses += 1;
    if (this.presses === 1) {
      ball.vx = side * 1.2;
      ball.vy = -2.6;
    } else {
      // 같은 도장에 또 걸린 공은 구멍 쪽으로 튕겨 준다: 한 홀에 갇히지 않는다
      const toX = this.course.cup[0] - ball.x,
        toY = this.course.cup[1] - ball.y,
        away = Math.hypot(toX, toY) || 1;
      const speed = 2.6 + away * 0.9;
      ball.vx = (toX / away) * speed;
      ball.vy = (toY / away) * speed;
    }
    out.push({ type: "stamped" });
    this.turn("flat");
  }

  private sink(out: Happening[]) {
    const isGood = this.strokes <= this.course.par;
    if (isGood) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    } else this.combo = 0;
    this.queued = null;
    const { combo, strokes } = this;
    out.push({ type: "sink", isGood, combo, strokes });
    this.turn("sink");
    if (this.hole < this.courses.length - 1) return;
    this.turn("done");
    out.push({ type: "clear" });
  }

  private leave(out: Happening[]) {
    this.hole += 1;
    this.ground = new Ground(this.course, this.shifts[this.hole]);
    this.bare = bareOf(this.ground);
    this.clock = 0;
    this.strokes = 0;
    this.slips = 0;
    this.presses = 0;
    this.place(this.course.tee);
    this.turn("fly");
    out.push({ type: "arrive", hole: this.hole });
  }
}

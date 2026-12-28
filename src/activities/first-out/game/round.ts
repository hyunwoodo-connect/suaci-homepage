import type { Job, Shift } from "./deal";
import type { Rolling } from "./push";
import { clampPower, kickOf, roll } from "./push";
import type { Ground, Make } from "./rules";
import {
  ARM,
  BAY_HALF,
  BOUNCE,
  BOUNCE_BACK,
  BUMP_SPEED,
  BUMPS_TO_CALL,
  CALL_MAX_MS,
  CALL_MORE_MS,
  CALL_MS,
  CATCH_ARM,
  CATCH_POWER,
  CHOCK_MISS_MS,
  CHOCK_SPEED,
  FINALE_MS,
  FLOP_MAX_MS,
  FLOP_MORE_MS,
  FLOP_MS,
  HEAVE_MS,
  JOG,
  KEEP_UP,
  LEAVE_MS,
  MAKES,
  RUNAWAY_SPEED,
  RUNAWAY_WARN_MS,
  SCOOT_MS,
  STAND_OFF,
  STOP_AT,
  STUCK_MS,
  WHIFF_MS,
} from "./rules";

// 한 판의 판정 — 그림 없이 숫자만. 시간은 바깥에서 받는다(ms, 벽시계).
// 아바타는 통로에 한 줄로 선 차를 한 대씩 밀어 빈 칸에 세운다. 겨루는 것은 힘 조절과 때맞춤이다

/** 차의 지금: 서 있다 · 굴러간다 · (금요일) 곧 굴러올 참 · 굴러온다 · 고깔로 괴었다 · 아바타가 받치고 있다 */
export type CarMode = "rest" | "roll" | "warn" | "runaway" | "chocked" | "held";

/** 쓸었을 때의 답: 묶여 있다 · 기억해 뒀다 · 헛손질 · 꿈쩍 안 한다 · 밀었다 · 굴러오는 차를 붙잡았다 · 힘이 모자라 못 붙잡았다 */
export type Swiped = "busy" | "queued" | "whiff" | "stuck" | "shoved" | "caught" | "weak";

/** 톡 눌렀을 때의 답: 묶여 있다 · 괼 것이 없다 · 괴었다 · 빨라서 고깔이 튕겨 나갔다 */
export type Tapped = "busy" | "none" | "chocked" | "kicked";

/** 판에서 일어난 일(그리는 쪽이 몸짓과 소리로 옮긴다) */
export type RoundEvent =
  | { type: "shoved"; power: number }
  | { type: "stuck" | "whiff" | "weak" | "caught" | "chocked" | "kicked" | "held" | "settled" }
  | { type: "parked"; car: number; isSnug: boolean }
  | { type: "bump" | "hit"; isCalled: boolean }
  | { type: "next"; car: number }
  | { type: "runaway"; car: number }
  | { type: "leave" | "day" | "done" };

/** 한 걸음의 길이(ms)와, 한 번에 따라잡는 시간의 끝(탭을 벗어났다 돌아와도 차가 튀지 않는다) */
const STEP_MS = 8,
  CATCH_UP_MS = 250;

/** 한 판: 월요일부터 금요일까지 */
export class Round {
  dayAt = 0;
  jobAt = 0;
  /** 지금 미는 차의 자리·빠르기와 상태 */
  readonly car: Rolling = { s: 0, v: 0 };
  mode: CarMode = "rest";
  /** 아바타의 자리(m) */
  heroAt = 0;
  startedAt: number | null = null;
  clearedAt: number | null = null;
  shoves = 0;
  bumps = 0;
  calls = 0;
  parked = 0;
  /** 다 깨고 주말 장면까지 끝났다 */
  isDone = false;
  private phase: "play" | "scoot" | "leave" = "play";
  private phaseEnd = 0;
  private simAt: number | null = null;
  private tiedUntil = 0;
  private callFrom = 0;
  private callUntil = 0;
  private streak = 0;
  private queued: number | null = null;
  private warnUntil = 0;
  private bounceTo = Infinity;
  private events: RoundEvent[] = [];

  constructor(readonly week: readonly Shift[]) {
    this.place();
  }

  get shift(): Shift {
    return this.week[this.dayAt];
  }

  get job(): Job {
    return this.shift.jobs[this.jobAt];
  }

  get make(): Make {
    return MAKES[this.job.kind];
  }

  get ground(): Ground {
    return this.shift.ground;
  }

  /** 닷새를 다 치웠다(시계가 섰다) */
  get isCleared(): boolean {
    return this.clearedAt !== null;
  }

  /** 그날의 차를 다 치우고 내 차를 타고 나가는 중이다 */
  get isLeaving(): boolean {
    return this.phase === "leave";
  }

  /** 주차한 차가 옆 칸으로 비켜 들어가는 중이다 */
  get isScooting(): boolean {
    return this.phase === "scoot";
  }

  /** 차의 꽁무니 */
  get rear(): number {
    return this.car.s - this.make.long / 2;
  }

  /** 손이 차에 닿나 */
  get isInReach(): boolean {
    return this.rear - this.heroAt <= ARM;
  }

  /** 차의 가운데가 빈 칸 안에 있나 */
  get isOverBay(): boolean {
    const off = this.car.s - this.job.bay;
    return Math.abs(off) <= BAY_HALF;
  }

  /** 손이 묶여 있나(미는 중·엉덩방아·전화) */
  isTied(now: number): boolean {
    return now < this.tiedUntil;
  }

  /** 전화를 받는 중인가 */
  isCalling(now: number): boolean {
    return now >= this.callFrom && now < this.callUntil;
  }

  /** 나가는 길의 어디쯤인가(0..1) */
  leaving(now: number): number {
    if (this.phase !== "leave") return 0;
    const whole = this.isCleared ? LEAVE_MS + FINALE_MS : LEAVE_MS,
      left = this.phaseEnd - now;
    const gone = 1 - left / whole,
      raised = Math.max(0, gone);
    return Math.min(1, raised);
  }

  /** 지금까지 걸린 시간(ms). 첫 손짓부터 마지막 차를 세울 때까지 */
  elapsed(now: number): number {
    if (this.startedAt === null) return 0;
    return (this.clearedAt ?? now) - this.startedAt;
  }

  /** 그동안 일어난 일을 꺼낸다 */
  drain(): RoundEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** 아래에서 위로 쓸었다 — 그 세기(0..1)로 민다 */
  swipe(power: number, now: number): Swiped {
    this.tick(now);
    if (this.phase !== "play" || this.isCleared) return "busy";
    if (this.isTied(now)) {
      // 미는 중에 넣은 손짓 하나는 기억했다가 잇는다(엉덩방아·전화 중에는 안 받는다)
      if (now >= this.callUntil && this.tiedUntil - now <= HEAVE_MS) this.queued = power;
      return this.queued === null ? "busy" : "queued";
    }
    this.startedAt ??= now;
    if (this.mode === "warn" || this.mode === "runaway") return this.catchCar(power, now);
    const canPush = this.mode === "rest" || this.mode === "chocked" || this.mode === "held",
      isClose = this.isInReach && (canPush || this.car.v <= KEEP_UP);
    if (!isClose) {
      this.queued = power;
      return "queued";
    }
    return this.shove(power, now);
  }

  /** 톡 눌렀다 — 오르막에서 굴러가는 차의 바퀴에 고깔을 괸다 */
  tap(now: number): Tapped {
    this.tick(now);
    if (this.phase !== "play" || this.isTied(now)) return "busy";
    if (this.ground.slope === 0 || this.mode !== "roll") return "none";
    if (Math.abs(this.car.v) > CHOCK_SPEED) {
      this.tiedUntil = now + CHOCK_MISS_MS;
      this.events.push({ type: "kicked" });
      return "kicked";
    }
    this.car.v = 0;
    this.mode = "chocked";
    this.events.push({ type: "chocked" });
    if (this.isOverBay) this.park(now, false);
    return "chocked";
  }

  /** 시계를 그때까지 돌린다 */
  tick(now: number) {
    this.simAt ??= now;
    if (now - this.simAt > CATCH_UP_MS) this.simAt = now - CATCH_UP_MS;
    while (this.simAt + STEP_MS <= now) {
      this.simAt += STEP_MS;
      this.step(this.simAt);
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 지금 차례의 차를 제자리에 세운다
  private place() {
    const { job } = this;
    this.car.s = job.from;
    this.car.v = 0;
    this.mode = "rest";
    this.queued = null;
    this.bounceTo = Infinity;
    // 하루의 첫 차에는 처음부터 손이 닿아 있다
    if (this.jobAt === 0) this.heroAt = this.rear - STAND_OFF;
  }

  private shove(power: number, now: number): Swiped {
    const gained = kickOf(power, this.make.mass);
    this.queued = null;
    if (gained === 0) {
      this.tiedUntil = now + STUCK_MS;
      this.events.push({ type: "stuck" });
      return "stuck";
    }
    const rolling = Math.max(0, this.car.v);
    this.car.v = rolling + gained;
    this.mode = "roll";
    this.shoves += 1;
    this.tiedUntil = now + HEAVE_MS;
    const clamped = clampPower(power);
    this.events.push({ type: "shoved", power: clamped });
    return "shoved";
  }

  // 굴러오는 차를 마주 민다: 손이 닿을 때, 넉넉한 힘이어야 선다
  private catchCar(power: number, now: number): Swiped {
    const isNear = this.mode === "runaway" && this.rear - this.heroAt <= CATCH_ARM;
    if (!isNear) {
      this.tiedUntil = now + WHIFF_MS;
      this.events.push({ type: "whiff" });
      return "whiff";
    }
    this.tiedUntil = now + HEAVE_MS;
    if (clampPower(power) < CATCH_POWER) {
      this.events.push({ type: "weak" });
      return "weak";
    }
    this.car.v = 0;
    this.mode = "rest";
    this.events.push({ type: "caught" });
    return "caught";
  }

  private step(now: number) {
    if (this.isDone) return;
    if (this.phase === "scoot") {
      if (now >= this.phaseEnd) this.afterScoot(now);
      return;
    }
    if (this.phase === "leave") {
      if (now >= this.phaseEnd) this.afterLeave();
      return;
    }
    const dt = STEP_MS / 1000;
    this.moveCar(now, dt);
    if (this.phase !== "play") return;
    this.moveHero(now, dt);
    const canPush = this.mode === "rest" || this.mode === "chocked" || this.mode === "held";
    if (this.queued !== null && canPush && this.isInReach && !this.isTied(now))
      this.shove(this.queued, now);
  }

  private moveCar(now: number, dt: number) {
    const { car, job } = this;
    if (this.mode === "warn" && now >= this.warnUntil) {
      this.mode = "runaway";
      car.v = -RUNAWAY_SPEED;
    }
    if (this.mode === "runaway") {
      car.s += car.v * dt;
      if (this.rear - this.heroAt <= 0.2) this.crash(now, "hit");
      return;
    }
    if (this.mode !== "roll") return;
    const wasForward = car.v > 0;
    roll(car, this.ground, dt);
    const wall = job.bay + BAY_HALF,
      stop = job.bay + STOP_AT;
    if (wasForward && this.ground.hasStops && car.s >= stop) {
      car.s = stop;
      car.v = 0;
      this.park(now, true);
    } else if (wasForward && car.s >= wall) {
      car.s = wall;
      if (car.v > BUMP_SPEED) this.crash(now, "bump");
      else car.v = 0;
    }
    if (this.phase !== "play") return;
    if (car.v < 0 && this.rear - this.heroAt <= STAND_OFF) {
      // 튕겨 나온 차는 엉덩방아 찧은 아바타를 밀고 나온다(빈 칸 앞까지)
      if (car.s > this.bounceTo) this.heroAt = this.rear - STAND_OFF;
      else this.hold();
    } else if (car.v === 0 && this.mode === "roll") this.settle(now);
  }

  // 굴러오던 차가 아바타의 손에 닿았다: 받쳐 세운다
  private hold() {
    this.car.v = 0;
    this.car.s = this.heroAt + STAND_OFF + this.make.long / 2;
    this.mode = this.ground.slope > 0 ? "held" : "rest";
    this.events.push({ type: "held" });
  }

  // 차가 섰다: 빈 칸 안이면 주차, 오르막이면 도로 굴러 내려온다
  private settle(now: number) {
    if (this.ground.slope > 0) {
      this.car.v = -0.01;
      return;
    }
    this.mode = "rest";
    if (this.isOverBay) this.park(now, false);
    else this.events.push({ type: "settled" });
  }

  // 쿵: 뒤차를 들이받았거나(bump) 굴러온 차에 받혔다(hit). 놀라 엉덩방아를 찧고, 쌓이면 전화가 온다
  private crash(now: number, type: "bump" | "hit") {
    const { car } = this;
    if (type === "bump") {
      car.v = -BOUNCE;
      this.bounceTo = car.s - BOUNCE_BACK;
    } else {
      car.v = 0;
      car.s = this.heroAt + STAND_OFF + this.make.long / 2;
      this.mode = "rest";
    }
    this.bumps += 1;
    this.streak += 1;
    this.queued = null;
    const longer = FLOP_MS + (this.bumps - 1) * FLOP_MORE_MS;
    this.tiedUntil = now + Math.min(FLOP_MAX_MS, longer);
    const isCalled = this.streak >= BUMPS_TO_CALL;
    if (isCalled) {
      const ring = CALL_MS + this.calls * CALL_MORE_MS;
      this.streak = 0;
      this.calls += 1;
      this.callFrom = this.tiedUntil;
      this.callUntil = this.callFrom + Math.min(CALL_MAX_MS, ring);
      this.tiedUntil = this.callUntil;
    }
    this.events.push({ type, isCalled });
  }

  private park(now: number, isSnug: boolean) {
    const { shift } = this,
      isLastCar = this.jobAt === shift.jobs.length - 1,
      isLastDay = this.dayAt === this.week.length - 1;
    this.car.v = 0;
    this.mode = "rest";
    this.parked += 1;
    this.queued = null;
    this.phase = "scoot";
    this.phaseEnd = now + SCOOT_MS;
    if (isLastCar && isLastDay) this.clearedAt = now;
    this.events.push({ type: "parked", car: this.jobAt, isSnug });
  }

  private afterScoot(now: number) {
    const { jobs } = this.shift;
    if (this.jobAt < jobs.length - 1) {
      this.jobAt += 1;
      this.place();
      this.phase = "play";
      this.events.push({ type: "next", car: this.jobAt });
      if (!this.job.isRunaway) return;
      this.mode = "warn";
      this.warnUntil = now + RUNAWAY_WARN_MS;
      this.events.push({ type: "runaway", car: this.jobAt });
      return;
    }
    const whole = this.isCleared ? LEAVE_MS + FINALE_MS : LEAVE_MS;
    this.phase = "leave";
    this.phaseEnd = now + whole;
    this.events.push({ type: "leave" });
  }

  private afterLeave() {
    if (this.isCleared) {
      this.isDone = true;
      this.events.push({ type: "done" });
      return;
    }
    this.dayAt += 1;
    this.jobAt = 0;
    this.phase = "play";
    this.place();
    this.events.push({ type: "day" });
  }

  // 아바타는 선 차로 걸어가 붙고, 느린 차는 붙어서 따라간다. 굴러오는 차는 제자리에서 기다린다
  private moveHero(now: number, dt: number) {
    if (now < this.tiedUntil - HEAVE_MS) return;
    const { mode } = this,
      isSettled = mode === "rest" || mode === "chocked" || mode === "held",
      isSlow = mode === "roll" && this.ground.slope === 0 && this.car.v >= 0,
      follows = isSettled || (isSlow && this.car.v <= KEEP_UP);
    if (!follows) return;
    const goal = this.rear - STAND_OFF,
      stride = JOG * dt;
    const stepped = this.heroAt + stride;
    if (goal > this.heroAt) this.heroAt = Math.min(goal, stepped);
  }
}

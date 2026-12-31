import type { Job, Shift } from "./deal";
import type { Rolling } from "./push";
import { paceOf, reachOf, roll, shove } from "./push";
import type { Ground, Make } from "./rules";
import {
  ARM,
  BUMP_SPEED,
  BUMPS_TO_CALL,
  CALL_MAX_MS,
  CALL_MORE_MS,
  CALL_MS,
  CATCH_SPEED,
  CHOCK_MISS_MS,
  CHOCK_SHOW_MS,
  CHOCK_SPEED,
  DAYS,
  EASE_AFTER,
  EASE_MOST,
  EASE_STEP,
  FINALE_MS,
  FLOP_MAX_MS,
  FLOP_MORE_MS,
  FLOP_MS,
  GATE_DAY,
  GATE_MS,
  HAND_SMOOTH_MS,
  JOG,
  KEEP_UP,
  LEAVE_MS,
  LOW_STOP_SPEED,
  MAKES,
  OVER,
  RAM_SPEED,
  RUNAWAY_SPEED,
  RUNAWAY_WARN_MS,
  SCOOT_MS,
  STAND_OFF,
  STOP_AT,
} from "./rules";

// 한 판의 판정 — 그림 없이 숫자만. 시간은 바깥에서 받는다(ms, 벽시계).
// 아바타는 통로에 한 줄로 선 차를 한 대씩 밀어 빈 칸에 세운다. 손가락을 대고 끄는 동안 차에 붙어 같이 밀고,
// 떼면 그때의 빠르기로 굴러가다 선다 — 겨루는 것은 "칸 조금 앞에서, 알맞은 빠르기로 놓기"다

/** 차의 지금: 서 있다 · 아바타가 붙어 밀고 있다 · 굴러간다 · (금요일) 곧 굴러올 참 · 굴러온다 · 고깔로 괴었다 */
export type CarMode = "rest" | "push" | "roll" | "warn" | "runaway" | "chocked";

/** 톡 눌렀을 때의 답: 묶여 있다 · 괼 것이 없다 · 괴었다 · 빨라서 고깔이 튕겨 나갔다 */
export type Tapped = "busy" | "none" | "chocked" | "kicked";

/** 판에서 일어난 일(그리는 쪽이 몸짓과 소리로 옮긴다) */
export type RoundEvent =
  | { type: "let"; speed: number }
  | { type: "grab" | "caught" | "chocked" | "kicked" | "settled" | "hopped" | "closing" | "shut" }
  | { type: "parked"; car: number; isSnug: boolean }
  | { type: "bump" | "hit"; isCalled: boolean }
  | { type: "next"; car: number }
  | { type: "runaway"; car: number }
  | { type: "leave" | "day" | "done" };

/** 한 걸음의 길이(ms)와, 한 번에 따라잡는 시간의 끝(탭을 벗어났다 돌아와도 차가 튀지 않는다) */
const STEP_MS = 8,
  CATCH_UP_MS = 250;
/** 손가락의 빠르기가 이보다 작으면 멈춘 것으로 친다(m/초) · "여기까지" 표시는 이보다 빠를 때 뜬다 */
const STILL = 0.08,
  FLAG_SPEED = 0.5;

/** 한 판: 월요일부터 금요일까지 */
export class Round {
  dayAt = 0;
  jobAt = 0;
  /** 지금 미는 차의 자리·빠르기와 상태 */
  readonly car: Rolling = { s: 0, v: 0 };
  mode: CarMode = "rest";
  /** 아바타의 자리(m) */
  heroAt = 0;
  /** 고르게 읽은 손가락의 빠르기(m/초, 오른쪽이 +) */
  hand = 0;
  /** 손가락이 화면에 닿아 있나 */
  isDown = false;
  startedAt: number | null = null;
  clearedAt: number | null = null;
  bumps = 0;
  calls = 0;
  parked = 0;
  /** 요일마다의 쿵 */
  readonly bumpsByDay: number[];
  /** 다 깨고 주말 장면까지 끝났다 */
  isDone = false;
  private phase: "play" | "chock" | "scoot" | "leave" = "play";
  private phaseEnd = 0;
  private simAt: number | null = null;
  private tiedUntil = 0;
  private callFrom = 0;
  private callUntil = 0;
  private streak = 0;
  /** 지금 차로 쿵 한 수 */
  private stuck = 0;
  private pending = 0;
  private warnUntil = 0;
  private gateFrom = 0;
  private gateUntil: number | null = null;
  private hasHopped = false;
  private events: RoundEvent[] = [];

  constructor(readonly week: readonly Shift[]) {
    this.bumpsByDay = week.map(() => 0);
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

  /** 주차한 차가 옆 칸으로 비켜 들어가는 중이다(괸 고깔을 보여 주는 동안도) */
  get isScooting(): boolean {
    return this.phase === "scoot" || this.phase === "chock";
  }

  /** 차의 꽁무니 */
  get rear(): number {
    return this.car.s - this.make.long / 2;
  }

  /** 손이 차에 닿나 */
  get isInReach(): boolean {
    return this.rear - this.heroAt <= ARM;
  }

  /** 거듭 쿵 한 칸이 넓어진 만큼(m) */
  get ease(): number {
    const over = this.stuck - EASE_AFTER + 1,
      wider = Math.max(0, over) * EASE_STEP;
    return Math.min(EASE_MOST, wider);
  }

  /** 지금 칸의 너그러움(m) */
  get half(): number {
    return this.job.half + this.ease;
  }

  /** "여기까지" 표시의 진하기 — 거듭 쿵 하면 없던 날에도 돌아온다 */
  get hint(): number {
    const own = DAYS[this.dayAt].hint;
    return this.ease > 0 ? Math.max(0.8, own) : own;
  }

  /** 차의 가운데가 빈 칸 안에 있나 */
  get isOverBay(): boolean {
    const off = this.car.s - this.job.bay;
    return Math.abs(off) <= this.half;
  }

  /** 넘친 차가 뒤차에 닿는 자리 */
  get wall(): number {
    return this.job.bay + this.job.half + OVER;
  }

  /** "지금 놓으면 여기까지": 밀고 있을 때만, 차의 가운데가 설 자리. 아니면 null */
  get flag(): number | null {
    if (this.mode !== "push" || this.car.v < FLAG_SPEED) return null;
    const { job } = this,
      end = job.stop === "tall" ? job.bay + STOP_AT : this.wall,
      there = this.car.s + reachOf(this.car.v, this.ground);
    return Math.min(end, there);
  }

  /** 손이 묶여 있나(휘청·전화) */
  isTied(now: number): boolean {
    return now < this.tiedUntil;
  }

  /** 전화를 받는 중인가 */
  isCalling(now: number): boolean {
    return now >= this.callFrom && now < this.callUntil;
  }

  /** 수요일부터 그날의 마지막 차: 차단기가 얼마나 열려 있나(1 → 0). 내려오는 중이 아니면 null */
  gateLeft(now: number): number | null {
    if (this.gateUntil === null) return null;
    const left = (this.gateUntil - now) / (this.gateUntil - this.gateFrom),
      capped = Math.min(1, left);
    return Math.max(0, capped);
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

  /** 지금까지 걸린 시간(ms). 처음 끈 때부터 마지막 차를 세울 때까지 */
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

  /** 손가락을 댔다 — 대고만 있으면 아무 일도 없다(힘이 차오르지 않는다) */
  grab(now: number) {
    this.tick(now);
    this.isDown = true;
    this.pending = 0;
    this.hand = 0;
  }

  /** 손가락이 옆으로 그만큼(m, 오른쪽이 +) 움직였다 */
  drag(meters: number, now: number) {
    if (!this.isDown) return;
    if (this.phase === "play" && meters !== 0) this.startedAt ??= now;
    this.pending += meters;
    this.tick(now);
  }

  /** 손가락을 뗐다 — 밀던 차는 그때의 빠르기로 굴러간다 */
  release(now: number) {
    this.tick(now);
    this.isDown = false;
    this.hand = 0;
    this.pending = 0;
    if (this.mode === "push") this.letGo();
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
    if (this.isOverBay) {
      // 괸 고깔을 잠깐 보여 준 뒤에 주차로 넘어간다
      this.phase = "chock";
      this.phaseEnd = now + CHOCK_SHOW_MS;
    }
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
    this.hasHopped = false;
    this.stuck = 0;
    // 하루의 첫 차에는 처음부터 손이 닿아 있다
    if (this.jobAt === 0) this.heroAt = this.rear - STAND_OFF;
  }

  private step(now: number) {
    if (this.isDone) return;
    if (this.phase === "chock") {
      if (now < this.phaseEnd) return;
      this.phase = "play";
      this.park(now, false);
      return;
    }
    if (this.phase === "scoot") {
      if (now >= this.phaseEnd) this.afterScoot(now);
      return;
    }
    if (this.phase === "leave") {
      if (now >= this.phaseEnd) this.afterLeave();
      return;
    }
    const dt = STEP_MS / 1000;
    this.readHand(now);
    this.watchGate(now);
    this.moveCar(now, dt);
    if (this.phase === "play") this.moveHero(now, dt);
  }

  // 손가락의 빠르기를 고르게 읽는다. 묶여 있으면 손이 없는 셈이다
  private readHand(now: number) {
    const raw = this.pending / (STEP_MS / 1000),
      decay = -STEP_MS / HAND_SMOOTH_MS,
      blend = 1 - Math.exp(decay);
    this.pending = 0;
    this.hand += (raw - this.hand) * blend;
    if (!this.isDown || this.isTied(now) || Math.abs(this.hand) < STILL) this.hand = 0;
  }

  // 수요일부터 그날의 마지막 차의 차단기: 다 내려오면 경비실 전화를 받고, 다시 열려 또 내려온다
  private watchGate(now: number) {
    if (this.gateUntil === null || now < this.gateUntil || this.isTied(now)) return;
    this.ring(now);
    this.gateFrom = this.callUntil;
    this.gateUntil = this.callUntil + GATE_MS;
    if (this.mode === "push") this.letGo();
    this.events.push({ type: "shut" });
  }

  private moveCar(now: number, dt: number) {
    const { car } = this;
    if (this.mode === "warn" && now >= this.warnUntil) {
      this.mode = "runaway";
      car.v = -RUNAWAY_SPEED;
    }
    if (this.mode === "runaway") {
      car.s += car.v * dt;
      if (this.rear - this.heroAt <= STAND_OFF) this.meet(now);
      return;
    }
    this.attach(now);
    if (this.mode === "push") {
      // 굴러와 받힌 차는 제자리보다 뒤에 서 있다 — 당긴다고 앞으로 건너뛰지 않게 지금 자리도 하한이다
      const floor = Math.min(this.job.from, car.s);
      shove(car, this.hand, this.make.mass, this.ground, dt);
      if (car.s < floor && car.v < 0) {
        car.s = floor;
        car.v = 0;
      }
    } else if (this.mode === "roll") roll(car, this.ground, dt);
    else return;
    this.limit(now);
    if (this.phase !== "play") return;
    if (this.mode === "push") {
      this.heroAt = this.rear - STAND_OFF;
      // 밀던 차를 칸 안에 세우면 주차다(오르막에서는 괴어야 한다)
      if (car.v === 0 && this.hand === 0 && this.isOverBay && this.ground.slope === 0)
        this.park(now, false);
    } else if (this.mode === "roll") this.afterRoll(now);
  }

  // 손가락이 닿아 있고 손이 차에 닿으면 붙는다
  private attach(now: number) {
    if (this.mode === "push") {
      if (!this.isDown || this.isTied(now)) this.letGo();
      return;
    }
    const canHold = this.mode === "rest" || this.mode === "chocked" || this.mode === "roll";
    if (!this.isDown || this.isTied(now) || !canHold || !this.isInReach) return;
    this.mode = "push";
    this.events.push({ type: "grab" });
  }

  // 굴러온 차가 아바타에 닿았다: 그때 넉넉히 밀고 있으면 세우고 그대로 민다, 아니면 받힌다
  private meet(now: number) {
    const isPushing = this.isDown && !this.isTied(now) && this.hand >= CATCH_SPEED;
    if (!isPushing) {
      this.crash(now, "hit");
      return;
    }
    this.car.v = 0;
    this.mode = "push";
    this.events.push({ type: "caught" });
  }

  private letGo() {
    // 당기던 차는 놓으면 그 자리에 선다(평지 — 뒤로 더 굴러가지 않는다)
    if (this.car.v < 0 && this.ground.slope === 0) this.car.v = 0;
    this.mode = "roll";
    this.events.push({ type: "let", speed: this.car.v });
  }

  // 앞쪽의 끝: 바퀴 턱에 걸리거나, 칸을 넘쳐 뒤차에 닿는다
  private limit(now: number) {
    const { car, job } = this,
      stop = job.bay + STOP_AT;
    if (car.v <= 0) return;
    const isAtStop = car.s >= stop && !this.hasHopped,
      isCaught = job.stop === "tall" || (job.stop === "low" && car.v <= LOW_STOP_SPEED);
    if (isAtStop && isCaught) {
      car.s = stop;
      car.v = 0;
      this.park(now, true);
      return;
    }
    if (isAtStop && job.stop === "low") {
      this.hasHopped = true;
      this.events.push({ type: "hopped" });
    }
    if (car.s < this.wall) return;
    const isRamming = this.mode === "push" && paceOf(this.hand, this.make.mass) > RAM_SPEED;
    car.s = this.wall;
    if (car.v > BUMP_SPEED || isRamming) this.crash(now, "bump");
    else car.v = 0;
  }

  // 손을 뗀 차: 서면 자리를 잡고, 오르막에서는 아바타를 밀고 처음 자리까지 도로 굴러 내려온다
  private afterRoll(now: number) {
    const { car, job } = this;
    if (car.v < 0 && this.rear - this.heroAt <= STAND_OFF) this.heroAt = this.rear - STAND_OFF;
    if (car.v < 0 && car.s <= job.from) {
      car.s = job.from;
      car.v = 0;
      this.heroAt = this.rear - STAND_OFF;
      this.mode = "rest";
      this.events.push({ type: "settled" });
      return;
    }
    if (car.v !== 0 || this.ground.slope > 0) return;
    this.mode = "rest";
    if (this.isOverBay) this.park(now, false);
    else this.events.push({ type: "settled" });
  }

  // 쿵: 뒤차를 들이받았거나(bump) 굴러온 차에 받혔다(hit). 차는 그 자리에 서고, 놀라 선 채로 휘청하고, 쌓이면 전화가 온다
  private crash(now: number, type: "bump" | "hit") {
    const { car } = this;
    car.v = 0;
    if (type === "hit") car.s = this.heroAt + STAND_OFF + this.make.long / 2;
    this.mode = "rest";
    this.bumps += 1;
    this.bumpsByDay[this.dayAt] += 1;
    this.streak += 1;
    this.stuck += 1;
    const longer = FLOP_MS + (this.bumps - 1) * FLOP_MORE_MS;
    this.tiedUntil = now + Math.min(FLOP_MAX_MS, longer);
    const isCalled = this.streak >= BUMPS_TO_CALL;
    if (isCalled) {
      this.streak = 0;
      this.ring(this.tiedUntil);
    }
    this.events.push({ type, isCalled });
  }

  // 전화가 온다(from 부터) — 받을 때마다 길어진다
  private ring(from: number) {
    const long = CALL_MS + this.calls * CALL_MORE_MS;
    this.calls += 1;
    this.callFrom = from;
    this.callUntil = from + Math.min(CALL_MAX_MS, long);
    this.tiedUntil = this.callUntil;
  }

  private park(now: number, isSnug: boolean) {
    const { shift } = this,
      isLastCar = this.jobAt === shift.jobs.length - 1,
      isLastDay = this.dayAt === this.week.length - 1;
    this.car.v = 0;
    this.mode = "rest";
    this.parked += 1;
    this.gateUntil = null;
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
      const isLast = this.jobAt === jobs.length - 1 && this.dayAt >= GATE_DAY;
      if (isLast) {
        this.gateFrom = now;
        this.gateUntil = now + GATE_MS;
        this.events.push({ type: "closing" });
      }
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

  // 아바타는 선 차로 달려가 붙는다. 손가락을 대고 있으면 굴러가는 차도 쫓는다. 굴러오는 차는 제자리에서 기다린다
  private moveHero(now: number, dt: number) {
    if (this.isTied(now) || this.mode === "push") return;
    const { mode } = this,
      isSettled = mode === "rest" || mode === "chocked",
      isChased = mode === "roll" && this.car.v >= 0 && (this.isDown || this.car.v <= KEEP_UP);
    if (!isSettled && !isChased) return;
    const goal = this.rear - STAND_OFF,
      stepped = this.heroAt + JOG * dt;
    if (goal > this.heroAt) this.heroAt = Math.min(goal, stepped);
  }
}

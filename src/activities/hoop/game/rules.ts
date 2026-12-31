import { TURNS } from "../goal";

// 오늘부터 운동: 손가락으로 그리는 원을 따라 허리가 돌고, 훌라후프가 그 힘으로 돈다.
// 후프는 갑자기 빨라지지 못한다 — 조금 앞서 당기면 빨라지고, 확 돌리면 헛돈다. 딱 맞춰 돌리면 흥(groove)이 올라
// 더 빨리 돌 수 있다: 잘하는 손과 서툰 손이 여기서 갈린다. 그림은 모른다. 빠르기는 1초의 바퀴 수

/** 한 바퀴의 각 */
const ROUND = Math.PI * 2;
/** 후프가 손을 따라 빨라지는 정도(바퀴/초²) · 저절로 느려지는 정도 · 손이 이만큼 앞서면 헛돈다(바퀴/초) */
const PULL = 1.5,
  DRAG = 0.55,
  SLIP = 1.35;
/** 첫 판은 신나서 확 돌려도 후프가 따라온다 */
const EASY_PULL = 3.2;
/** 흥: 다 오르는 데 걸리는 시간(초) · 헛돌거나 흘러내릴 때 식는 시간(초) · 다 올랐을 때 더 빨라지는 만큼(바퀴/초) */
const WARM = 21,
  COOL = 2.2,
  BOOST = 1.7;
/** 헛돌아도 후프가 조금은 따라온다(바퀴/초²) — 세게만 돌리는 손도 갇히지 않는다 */
const SLIP_PULL = 0.5;
/** 바뀐 쪽을 이 안에 따라잡으면(초) 흥이 이만큼 껑충 오른다 */
const CATCH = 0.4,
  LEAP = 0.09;
/** 바뀐 뒤 거꾸로 돌리고 있어도 봐주는 시간(초) */
const NOTICE = 0.6;
/** 손이 이만큼 멈추면(초) 저절로 도는 바퀴는 세지 않는다 */
const IDLE = 0.35;
/** 떨어졌을 때 잃는 바퀴 */
const LOST = 5,
  LOST_OVER = 8;
/** 후프를 다시 드는 시간(초) */
export const PICK_UP = 0.9;

/** 느린 박자에서 이보다 빠르면 후프가 몸을 타고 오른다(바퀴/초) · 놓칠 때마다 이만큼 봐준다 */
export const CALM = 1.65;
const MERCY = 0.12;
/** 빠른 박자에서 떨어지지 않는 가장 느린 빠르기 · 박자가 바뀐 뒤 봐주는 시간(초) */
const LIVELY = 1.2,
  SETTLE = 1.1;
/** 마지막 판에서 연달아 칠 때 두 번 사이(바퀴) */
const TWICE = 0.8;
/** 후프가 목까지 오르면 머리 위로 벗겨진다(허리가 1) */
const NECK = 2;

/** 판: 이만큼 돌리면 · 떨어지지 않는 가장 느린 빠르기 · 흥 없이 낼 수 있는 가장 빠른 빠르기 · 후프의 수 · 방향이 바뀌는 간격(바퀴) · 박자가 바뀌는 간격(초). 0 이면 안 바뀐다 */
export const STAGES = [
  { from: 0, low: 0.5, top: 1.5, hoops: 1, flipEvery: 0, tempoEvery: 0 },
  { from: 12, low: 0.8, top: 1.55, hoops: 1, flipEvery: 9, tempoEvery: 0 },
  { from: 40, low: 0.95, top: 1.6, hoops: 2, flipEvery: 8, tempoEvery: 0 },
  { from: 70, low: 1, top: 1.65, hoops: 3, flipEvery: 7, tempoEvery: 4 },
  // 마지막 열 바퀴: 후프가 넷, 박자가 숨 가쁘게 바뀌고 고양이가 연달아 두 번 친다
  { from: 90, low: 1.05, top: 1.7, hoops: 4, flipEvery: 5, tempoEvery: 3.2 },
] as const;
/** 방향이 바뀐다고 알리고 바뀔 때까지(초) · 바뀐 뒤 떨어지지 않게 봐주는 시간(초) */
export const WARN = 1.1;
const GRACE = 2,
  FLIP_GRACE = 1.2;

/** 박자: 느리게 돌려야 하는 때와 빠르게 돌려야 하는 때 */
export type Tempo = "free" | "slow" | "fast";

/** 게임에 알리는 일 */
export type Happening =
  | { type: "turn"; count: number }
  | { type: "warn"; way: 1 | -1 }
  | { type: "flip"; way: 1 | -1 }
  /** 바뀐 쪽을 바로 따라잡았다 */
  | { type: "caught" }
  | { type: "tempo"; tempo: Tempo }
  | { type: "drop" }
  | { type: "up" }
  | { type: "stage"; stage: number }
  | { type: "clear" };

/** 한 판 */
export class Spin {
  time = 0;
  /** 돌린 바퀴(소수까지) · 후프의 빠르기(늘 0 이상) · 후프의 각(rad) */
  turns = 0;
  speed = 0;
  angle = 0;
  /** 돌려야 하는 쪽: 1 이면 시계 방향 */
  way: 1 | -1 = 1;
  /** 후프의 높이: 2 면 목, 1 이면 허리, 0 이면 바닥 */
  height = 1;
  stage = 0;
  misses = 0;
  tempo: Tempo = "free";
  isClear = false;
  /** 손이 너무 앞서 헛도는 중 */
  isSlipping = false;
  /** 흥(0~1): 딱 맞춰 돌리면 오른다 */
  groove = 0;
  private flipLeft = Infinity;
  private tempoLeft = Infinity;
  private settling = 0;
  private wasTwice = false;
  /** 느린 박자를 놓친 횟수 */
  private overshot = 0;
  private warned = 0;
  private grace = 0;
  private down = 0;
  private isStarted = false;
  private isAgainst = false;
  private sinceFlip = Infinity;
  private idle = 0;

  /** random: 0 이상 1 미만 — 방향이 바뀌는 때를 판마다 다르게 한다 */
  constructor(private readonly random: () => number) {}

  get plan(): (typeof STAGES)[number] {
    return STAGES[this.stage];
  }

  /** 느린 박자인데 너무 빨라 후프가 오르는 중 */
  get isClimbing(): boolean {
    const most = CALM + this.overshot * MERCY;
    return this.tempo === "slow" && this.settling <= 0 && this.speed > most;
  }

  /** 느린 박자를 지키는 중 — 한 바퀴를 두 바퀴로 센다 */
  get isCareful(): boolean {
    return this.tempo === "slow" && this.settling <= 0 && !this.isClimbing && this.height <= 1;
  }

  get isDown(): boolean {
    return this.down > 0;
  }

  private get isLast(): boolean {
    return this.stage === STAGES.length - 1;
  }

  /** 곧 방향이 바뀐다 */
  get isWarned(): boolean {
    return this.warned > 0;
  }

  /** dt 초 흐른다. hand: 손가락이 도는 빠르기(시계 방향이 +) */
  advance(dt: number, hand: number): Happening[] {
    const out: Happening[] = [];
    if (this.isClear) return out;
    this.time += dt;
    if (this.down > 0) {
      this.down -= dt;
      this.speed = 0;
      if (this.down > 0) return out;
      this.height = 1;
      this.speed = this.plan.low + 0.35;
      this.grace = GRACE;
      this.settling = GRACE;
      out.push({ type: "up" });
    }
    const graceLeft = this.grace - dt;
    this.grace = Math.max(0, graceLeft);
    const settleLeft = this.settling - dt;
    this.settling = Math.max(0, settleLeft);
    const along = hand * this.way;
    this.drive(dt, along);
    this.answer(dt, along, out);
    this.sink(dt, out);
    if (this.down > 0) return out;
    this.count(dt, out);
    if (this.isClear) return out;
    this.turnTempo(dt, out);
    this.turnBack(dt, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 손이 멈췄는지, 바뀐 쪽을 얼마나 빨리 따라잡았는지 본다
  private answer(dt: number, hand: number, out: Happening[]) {
    this.idle = hand > 0.25 ? 0 : this.idle + dt;
    const before = this.sinceFlip;
    this.sinceFlip += dt;
    if (before > CATCH || hand < 0.5) return;
    this.sinceFlip = Infinity;
    const leapt = this.groove + LEAP;
    this.groove = Math.min(1, leapt);
    out.push({ type: "caught" });
  }

  // 손이 후프보다 조금 앞서면 당겨지고, 뒤처지거나 반대로 돌면 느려진다
  private drive(dt: number, hand: number) {
    const ahead = hand - this.speed,
      // 첫 판, 그리고 방향이 바뀌거나 다시 든 직후에는 확 돌려도 따라온다
      isEasy = this.stage === 0 || this.grace > 0;
    this.isSlipping = !isEasy && ahead > SLIP;
    if (hand > 0.25) this.isStarted = true;
    if (this.isSlipping) {
      const most = this.plan.top * 0.85,
        gain = SLIP_PULL * dt;
      this.speed += this.speed < most ? gain : -gain;
    } else if (ahead > 0) {
      const pull = isEasy ? EASY_PULL : PULL;
      const gained = pull * dt;
      this.speed += Math.min(gained, ahead);
    } else {
      // 느린 박자에서는 손을 늦추면 후프도 금세 따라 늦춰진다
      const against = hand < -0.2 || this.tempo === "slow" ? 2.2 : 1,
        dragged = DRAG * against * dt * 1.6,
        slowed = Math.min(-ahead, dragged);
      this.speed -= slowed;
    }
    this.isAgainst = hand < -0.2 && this.grace < FLIP_GRACE - NOTICE;
    this.warm(dt, ahead);
    const top = this.plan.top + this.groove * BOOST;
    const forward = Math.max(0, this.speed);
    this.speed = Math.min(top, forward);
  }

  // 손이 후프를 살짝 앞서 끌면 흥이 오르고, 헛돌거나 뒤처지면 식는다
  private warm(dt: number, ahead: number) {
    if (!this.isStarted) return;
    const isMatched = ahead > -0.25 && !this.isSlipping && this.height > 0.9,
      isCold = this.isSlipping || this.height < 0.9;
    if (isMatched) this.groove += dt / WARM;
    else if (isCold) this.groove -= dt / COOL;
    else this.groove -= dt / (COOL * 4);
    const warmed = Math.max(0, this.groove);
    this.groove = Math.min(1, warmed);
  }

  // 느리면 흘러내리고, 살아나면 다시 올라온다
  private sink(dt: number, out: Happening[]) {
    if (!this.isStarted) return;
    const isLively = this.tempo === "fast" && this.settling <= 0,
      low = isLively ? LIVELY : this.plan.low,
      isWeak = this.speed < low && this.grace <= 0;
    if (this.isClimbing) this.height += 0.85 * dt;
    if (this.height >= NECK) {
      this.overshot += 1;
      this.drop(out, LOST_OVER);
      return;
    }
    if (this.isClimbing) return;
    if (this.height > 1) {
      const fallen = this.height - 1.8 * dt;
      this.height = Math.max(1, fallen);
      return;
    }
    // 거꾸로 돌리는 손은 후프를 금세 떨어뜨린다
    const rise = this.isAgainst ? -2.2 : isWeak ? -0.75 : 1.2;
    this.height += rise * dt;
    this.height = Math.min(1, this.height);
    if (this.height <= 0) this.drop(out, LOST);
  }

  private drop(out: Happening[], lost: number) {
    this.height = 0;
    this.down = PICK_UP;
    this.misses += 1;
    this.groove = 0;
    // 마지막 열 바퀴에서 놓치면 그 앞 판까지 밀린다
    const floor = Math.min(this.plan.from, STAGES[3].from),
      kept = this.turns - lost;
    this.turns = Math.max(floor, kept);
    out.push({ type: "drop" });
  }

  private count(dt: number, out: Happening[]) {
    const before = Math.floor(this.turns),
      moved = this.speed * dt;
    this.angle += moved * ROUND * this.way;
    // 흘러내리는 후프도, 손을 놓아 저절로 도는 후프도 세지 않는다
    if (this.height < 0.55 || this.height > 1.25 || this.idle > IDLE) return;
    this.turns += this.isCareful ? moved * 2 : moved;
    this.flipLeft -= moved;
    const now = Math.floor(this.turns);
    if (now === before) return;
    out.push({ type: "turn", count: now });
    if (now >= TURNS) {
      this.isClear = true;
      out.push({ type: "clear" });
      return;
    }
    const next = STAGES[this.stage + 1];
    if (!next || now < next.from) return;
    this.stage += 1;
    this.grace = GRACE;
    this.warned = 0;
    // 판이 바뀐 것을 읽을 틈을 준다
    const soon = next.flipEvery * 0.4;
    this.flipLeft = Math.max(3, soon);
    this.tempoLeft = next.tempoEvery > 0 ? 1 : Infinity;
    out.push({ type: "stage", stage: this.stage });
  }

  // 박자가 바뀐다. 방향이 막 바뀌는 때와 겹치지 않게 기다린다
  private turnTempo(dt: number, out: Happening[]) {
    const { tempoEvery } = this.plan;
    this.tempoLeft -= dt;
    if (this.tempoLeft > 0 || this.warned > 0 || this.grace > 0) return;
    this.tempo = this.tempo === "slow" ? "fast" : "slow";
    this.settling = SETTLE;
    const spread = 0.8 + this.random() * 0.5;
    this.tempoLeft = tempoEvery * spread;
    out.push({ type: "tempo", tempo: this.tempo });
  }

  // 고양이가 후프를 툭 쳐서 반대로 돌린다: 먼저 알리고, 조금 뒤에 바뀐다
  private turnBack(dt: number, out: Happening[]) {
    const { flipEvery, low } = this.plan;
    if (flipEvery === 0) return;
    const other = this.way === 1 ? -1 : 1;
    if (this.warned > 0) {
      this.warned -= dt;
      if (this.warned > 0) return;
      this.warned = 0;
      this.way = other;
      const slowed = this.speed * 0.6;
      this.speed = Math.max(low, slowed);
      this.grace = FLIP_GRACE;
      this.sinceFlip = 0;
      const spread = 0.65 + this.random() * 0.7;
      const isTwice = this.isLast && !this.wasTwice;
      this.wasTwice = isTwice;
      this.flipLeft = isTwice ? TWICE : flipEvery * spread;
      out.push({ type: "flip", way: this.way });
      return;
    }
    if (this.flipLeft > 0) return;
    this.warned = WARN;
    out.push({ type: "warn", way: other });
  }
}

/** 원인지 볼 때 돌아보는 시간(초) · 가장 작은 원의 지름(px) */
const TRACE = 0.9,
  SMALLEST = 26;

/**
 * 손가락이 그리는 원을 읽는다: 어디에 얼마나 크게 그리든, 가는 쪽이 도는 빠르기를 잰다.
 * 갔다 왔다 하는 직선은 원이 아니다
 */
export class Stirrer {
  private x = 0;
  private y = 0;
  private heading: number | null = null;
  private turned = 0;
  private sharp = 0;
  private clock = 0;
  private trace: { x: number; y: number; at: number }[] = [];
  /** 돌고는 있는데 원이 아니다(납작하거나 너무 작다) */
  isFlat = false;
  /** 손이 도는 빠르기(바퀴/초, 화면에서 시계 방향이 +) */
  rate = 0;

  down(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.heading = null;
    this.trace = [];
  }

  move(x: number, y: number) {
    const dx = x - this.x,
      dy = y - this.y;
    if (Math.hypot(dx, dy) < 7) return;
    this.x = x;
    this.y = y;
    this.trace.push({ x, y, at: this.clock });
    const heading = Math.atan2(dy, dx);
    if (this.heading !== null) {
      const raw = heading - this.heading,
        rounds = raw / ROUND,
        over = Math.round(rounds),
        bend = raw - over * ROUND;
      // 홱 꺾인 것은 직선으로 왔다 간 것이다
      if (Math.abs(bend) > 1.9) this.sharp += 1;
      else this.turned += bend;
    }
    this.heading = heading;
  }

  // 요즘 지나온 자리가 원처럼 둥근지 본다: 비비는 손과 제자리에서 떠는 손을 거른다
  private look() {
    const since = this.clock - TRACE;
    this.trace = this.trace.filter((spot) => spot.at >= since);
    const { trace } = this;
    if (trace.length < 4) {
      this.isFlat = false;
      return;
    }
    const xs = trace.map((spot) => spot.x),
      ys = trace.map((spot) => spot.y),
      wide = Math.max(...xs) - Math.min(...xs),
      tall = Math.max(...ys) - Math.min(...ys),
      thin = Math.min(wide, tall),
      isWhole = this.clock - trace[0].at > TRACE * 0.6;
    this.isFlat = isWhole && (thin < SMALLEST || thin < Math.max(wide, tall) * 0.25);
  }

  up() {
    this.heading = null;
  }

  /** dt 초 동안 돈 만큼을 빠르기로 바꾼다(부드럽게) */
  settle(dt: number): number {
    this.clock += dt;
    this.look();
    const now = this.sharp > 0 || this.isFlat ? 0 : this.turned / ROUND / Math.max(dt, 0.001),
      fade = -9 * dt,
      share = 1 - Math.exp(fade);
    this.rate += (now - this.rate) * share;
    this.turned = 0;
    this.sharp = 0;
    return this.rate;
  }
}

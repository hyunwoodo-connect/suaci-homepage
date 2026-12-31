import { TURNS } from "../goal";

// 오늘부터 운동: 손가락으로 그리는 원을 따라 허리가 돌고, 훌라후프가 그 힘으로 돈다.
// 후프는 갑자기 빨라지지 못한다 — 조금씩 당기면 빨라지고, 확 돌리면 헛돈다. 그림은 모른다. 빠르기는 1초의 바퀴 수

/** 한 바퀴의 각 */
const ROUND = Math.PI * 2;
/** 후프가 손을 따라 빨라지는 정도(바퀴/초²) · 저절로 느려지는 정도 · 손이 이만큼 앞서면 헛돈다(바퀴/초) */
const PULL = 1.5,
  DRAG = 0.55,
  SLIP = 1.35;
/** 떨어졌을 때 잃는 바퀴 · 다시 드는 시간(초) */
const LOST = 6;
export const PICK_UP = 0.9;

/** 판: 이만큼 돌리면 · 떨어지지 않는 가장 느린 빠르기 · 가장 빠른 빠르기 · 후프의 수 · 방향이 바뀌는 간격(바퀴, 0 이면 안 바뀐다) */
export const STAGES = [
  { from: 0, low: 0.5, top: 2.3, hoops: 1, flipEvery: 0 },
  { from: 18, low: 0.7, top: 2.6, hoops: 1, flipEvery: 14 },
  { from: 48, low: 0.85, top: 2.8, hoops: 2, flipEvery: 13 },
  { from: 78, low: 0.95, top: 3.1, hoops: 3, flipEvery: 9 },
] as const;
/** 방향이 바뀐다고 알리고 바뀔 때까지(초) · 바뀐 뒤 떨어지지 않게 봐주는 시간(초) */
export const WARN = 1.1;
const GRACE = 1.5;

export type Happening =
  | { type: "turn"; count: number }
  | { type: "warn"; way: 1 | -1 }
  | { type: "flip"; way: 1 | -1 }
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
  /** 후프의 높이: 1 이면 허리, 0 이면 바닥 */
  height = 1;
  stage = 0;
  misses = 0;
  /** 떨어뜨리지 않고 돌린 바퀴 */
  combo = 0;
  bestCombo = 0;
  isClear = false;
  /** 손이 너무 앞서 헛도는 중 */
  isSlipping = false;
  private flipLeft = Infinity;
  private warned = 0;
  private grace = 0;
  private down = 0;
  private isStarted = false;

  get plan(): (typeof STAGES)[number] {
    return STAGES[this.stage];
  }

  get isDown(): boolean {
    return this.down > 0;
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
      out.push({ type: "up" });
    }
    this.grace = Math.max(0, this.grace - dt);
    this.drive(dt, hand * this.way);
    this.sink(dt, out);
    if (this.down > 0) return out;
    this.count(dt, out);
    this.turnBack(dt, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 손이 후프보다 조금 앞서면 당겨지고, 뒤처지거나 반대로 돌면 느려진다
  private drive(dt: number, hand: number) {
    const ahead = hand - this.speed;
    this.isSlipping = ahead > SLIP;
    if (hand > 0.25) this.isStarted = true;
    if (this.isSlipping) this.speed -= DRAG * dt;
    else if (ahead > 0) this.speed += Math.min(PULL * dt, ahead);
    else {
      const against = hand < -0.2 ? 2.2 : 1,
        slowed = Math.min(-ahead, DRAG * against * dt * 1.6);
      this.speed -= slowed;
    }
    this.speed = Math.min(this.plan.top, Math.max(0, this.speed));
  }

  // 느리면 흘러내리고, 살아나면 다시 올라온다
  private sink(dt: number, out: Happening[]) {
    if (!this.isStarted) return;
    const { low } = this.plan,
      isWeak = this.speed < low && this.grace <= 0;
    this.height += (isWeak ? -0.75 : 1.2) * dt;
    this.height = Math.min(1, this.height);
    if (this.height > 0) return;
    this.height = 0;
    this.down = PICK_UP;
    this.misses += 1;
    this.combo = 0;
    const floor = this.plan.from,
      kept = this.turns - LOST;
    this.turns = Math.max(floor, kept);
    out.push({ type: "drop" });
  }

  private count(dt: number, out: Happening[]) {
    const before = Math.floor(this.turns),
      moved = this.speed * dt;
    this.angle += moved * ROUND * this.way;
    // 흘러내리는 후프는 세지 않는다
    if (this.height < 0.55) return;
    this.turns += moved;
    this.combo += moved;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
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
    this.flipLeft = next.flipEvery * 0.4;
    out.push({ type: "stage", stage: this.stage });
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
      this.speed = Math.max(low, this.speed * 0.6);
      this.grace = 0.75;
      this.flipLeft = flipEvery;
      out.push({ type: "flip", way: this.way });
      return;
    }
    if (this.flipLeft > 0) return;
    this.warned = WARN;
    out.push({ type: "warn", way: other });
  }
}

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
  /** 손이 도는 빠르기(바퀴/초, 화면에서 시계 방향이 +) */
  rate = 0;

  down(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.heading = null;
  }

  move(x: number, y: number) {
    const dx = x - this.x,
      dy = y - this.y;
    if (Math.hypot(dx, dy) < 7) return;
    this.x = x;
    this.y = y;
    const heading = Math.atan2(dy, dx);
    if (this.heading !== null) {
      const raw = heading - this.heading,
        over = Math.round(raw / ROUND),
        bend = raw - over * ROUND;
      // 홱 꺾인 것은 직선으로 왔다 간 것이다
      if (Math.abs(bend) > 1.9) this.sharp += 1;
      else this.turned += bend;
    }
    this.heading = heading;
  }

  up() {
    this.heading = null;
  }

  /** dt 초 동안 돈 만큼을 빠르기로 바꾼다(부드럽게) */
  settle(dt: number): number {
    const now = this.sharp > 0 ? 0 : this.turned / ROUND / Math.max(dt, 0.001),
      fade = -9 * dt,
      share = 1 - Math.exp(fade);
    this.rate += (now - this.rate) * share;
    this.turned = 0;
    this.sharp = 0;
    return this.rate;
  }
}

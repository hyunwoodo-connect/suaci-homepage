import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";

import { Dog } from "./dog";
import { Field } from "./field";
import { distance } from "./math";
import { Plow } from "./plow";
import type { Block, Site, Spot, Thing, Town, Wish } from "./town";
import { blockGap, EDGE, layTown } from "./town";

// 한 판: 눈덩이가 구르고, 커지고, 부딪히고, 눈사람 자리에 올라간다. 그림은 모른다

/** 눈덩이의 가장 작은·가장 큰 반지름(m) */
export const SMALLEST = 0.42,
  BIGGEST = 1.3;
/** 바라는 크기에서 이만큼 어긋나도 된다 · 첫 머리는 이만큼 더 커도 된다 · 딱 맞음(m) */
export const FIT = 0.06,
  FIRST_EASE = 0.1,
  EXACT = 0.025;
/** 붙이려면 있어야 하는 반지름: 작은 것 · 중간 · 큰 것 · 차 지붕의 눈 */
export const NEED = [0, 0.56, 0.78] as const,
  CAR_NEED = 0.84;
/** 못 붙이는 것이 길을 막는 반지름(m) */
export const SPAN = [0.24, 0.5, 0.64] as const;
/** 한 덩이에 이만큼(초) 걸리면 눈이 훨씬 잘 붙고 받아 주는 크기가 넓어진다 · 해가 난 뒤에는 크기만 더 일찍 */
const PATIENT = 15,
  HASTY = 9;
/** 그때 눈이 붙는 배수 · 1초마다 넓어지는 크기(m) */
const HELP = 5,
  WIDEN = 0.02;
/** 한 판이 이보다(초) 길어지면 받아 주는 크기가 크게 넓어진다 */
const LATE = 90;
/** 자리의 원(m) · 눈덩이가 올라가는 시간(초) */
export const RING = 1.15,
  HOP = 0.8;
/** 눈 1m² 가 보태는 반지름의 제곱 · 첫 머리에서 · 붙은 것이 보태는 것 · 차 지붕의 눈이 보태는 것 */
const PACK = 0.029,
  FIRST_PACK = 0.1,
  STICK = [0.035, 0.08, 0.14] as const,
  CAP = 0.2;
/** 1초에 이만큼(m)보다 빨리 크면 덜 붙고(less 배), 더디 크면 더 붙는다(more 배) */
const PACE = { fast: 0.04, slow: 0.04, less: 0.1, more: 2.8 } as const;
/** 가장 빠를 때(작은 것·큰 것, m/s) · 손을 따라가는 빠르기 · 손을 떼면 느려지는 빠르기 */
const FAST = [4.7, 3.7] as const,
  FOLLOW = [3.4, 1.5] as const,
  COAST = 0.7;
/** 이보다 세게 박으면 눈이 떨어진다(m/s) */
const HARD = 1.7;
/** 녹는 빠르기(1초에 줄어드는 반지름의 제곱) */
const MELT = { sun: 0.17, steam: 0.42 } as const;
/** 해가 난 뒤: 1초에 줄어드는 반지름의 제곱(반지름이 1m 더 클 때마다 — 큰 것이 빨리 녹는다) · 자리 둘레의 눈이 못 쓰게 되는 거리(m) · 볕이 식는 데 걸리는 시간(초) */
const THAW = 0.085,
  BARE = 3.2,
  COOL = 20;
/** 눈이 다시 쌓이는 빠르기(1초에) — 눈사람을 세울수록 눈이 많이 온다 */
const FALLING = [0.008, 0.012, 0.035] as const;
/** 배우는 동안(초)은 박아도 눈이 떨어지지 않는다 */
const LEARNING = 9;

/** 일어난 일 */
export type Happening =
  | { type: "bump"; x: number; z: number; power: number }
  | { type: "crash"; by: "block" | "dog" | "plow"; x: number; z: number; before: number }
  | { type: "stick"; thing: Thing }
  | { type: "cap"; block: Block }
  | { type: "wrong"; isBig: boolean }
  | { type: "place"; wish: Wish; site: number; isExact: boolean; isDone: boolean }
  | { type: "land" }
  | { type: "growl" }
  | { type: "honk" }
  | { type: "clear" };

/** 눈덩이가 올라가고 사람이 새 눈덩이로 건너뛰는 동안 */
export interface Leap {
  since: number;
  /** 올라가는 눈덩이의 처음 자리와 크기 */
  from: Spot;
  r: number;
  wish: Wish;
  site: number;
}

/** 눈덩이 */
export interface Ball extends Spot {
  vx: number;
  vz: number;
  r: number;
}

/** 한 판 */
export class Round {
  readonly town: Town;
  readonly field: Field;
  readonly dog: Dog;
  readonly plow: Plow;
  readonly ball: Ball;
  /** 세운 눈사람 수 */
  stage = 0;
  /** 지금 자리에서 놓은 수 */
  placed = 0;
  /** 눈사람마다 놓인 크기(몸통, 머리) */
  readonly built: number[][];
  leap: Leap | null = null;
  misses = 0;
  clock = 0;
  isClear = false;
  /** 녹는 자리 위에 있다 */
  melting: "sun" | "steam" | null = null;
  /** 이 덩이를 굴린 시간(초) */
  private spent = 0;
  private isInRing = false;
  private safe = 0;
  private news: Happening[] = [];

  constructor(rng: Rng) {
    this.town = layTown(rng);
    this.ball = { ...this.town.start, vx: 0, vz: 0, r: SMALLEST };
    this.field = new Field(this.town);
    this.dog = new Dog(rng);
    this.plow = new Plow(rng, this.town.road.z);
    this.built = this.town.sites.map((site) => (site.ready > 0 ? [site.ready] : []));
  }

  get site(): Site {
    const last = this.town.sites.length - 1;
    return this.town.sites[Math.min(last, this.stage)];
  }

  /** 지금 바라는 크기 */
  get wish(): Wish {
    const { wishes } = this.site;
    const last = wishes.length - 1;
    return wishes[Math.min(last, this.placed)];
  }

  /** 받아 주는 크기의 끝 둘(m) */
  get band(): { low: number; high: number } {
    const ease = this.stage === 0 ? FIRST_EASE : 0,
      over = this.spent - (this.isThaw ? HASTY : PATIENT),
      late = Math.max(0, over) * WIDEN,
      most = 0.2,
      // 한 판이 아주 길어지면 무엇이든 받아 줘서 끝을 본다
      tired = (this.clock - LATE) * 0.012,
      mercy = Math.min(most, late) + clamp(tired, 0, 0.3);
    return {
      low: this.wish.r - FIT - ease / 2 - mercy,
      high: this.wish.r + FIT + ease + mercy * 1.5,
    };
  }

  /** 마지막 머리: 해가 나서 어디서든 녹는다 */
  get isThaw(): boolean {
    return this.stage === 2 && this.placed === 1 && !this.leap;
  }

  /** 지금 크기: 작다(-1) · 맞다(0) · 크다(1) */
  get size(): -1 | 0 | 1 {
    const { low, high } = this.band;
    if (this.ball.r < low) return -1;
    return this.ball.r > high ? 1 : 0;
  }

  /** 자리 가운데에 이만큼 다가오면 올라간다(m) */
  get touch(): number {
    const [body] = this.built[Math.min(this.stage, 2)];
    return body ? body + this.ball.r + 0.3 : 0.85;
  }

  /** 이 크기로 붙일 수 있나 */
  canTake(thing: Thing): boolean {
    return this.ball.r >= NEED[thing.size];
  }

  /** dt 초를 굴린다. (wantX, wantZ): 손이 끄는 쪽(길이 1까지) */
  step(dt: number, wantX: number, wantZ: number): Happening[] {
    this.news = [];
    if (this.isClear) return this.news;
    this.clock += dt;
    this.spent += dt;
    const safe = this.safe - dt;
    this.safe = Math.max(0, safe);
    const rate = FALLING[Math.min(2, this.stage)];
    if (this.isThaw) this.field.thaw(this.site, BARE, dt);
    else this.field.fall(dt, rate);
    this.moveOthers(dt);
    if (this.leap) {
      this.fly(this.leap, dt);
      return this.news;
    }
    this.roll(dt, wantX, wantZ);
    this.meetBlocks();
    this.meetOthers();
    this.meetThings();
    this.melt(dt);
    this.meetSite();
    return this.news;
  }

  /** 서 있는 눈사람(부딪히는 것)의 자리와 반지름 */
  standing(): { x: number; z: number; r: number }[] {
    const out: { x: number; z: number; r: number }[] = [];
    for (const [i, site] of this.town.sites.entries()) {
      const [body] = this.built[i];
      if (body) out.push({ x: site.x, z: site.z, r: body });
    }
    return out;
  }

  /** 그 둘레에 놓인 것을 치운다(끝에 누울 자리) */
  clearAround(spot: Spot) {
    for (const thing of this.town.things) if (distance(thing, spot) < 4.2) thing.isTaken = true;
  }

  /* ─── 내부 ─────────────────────────── */

  private roll(dt: number, wantX: number, wantZ: number) {
    const { ball } = this;
    const long = Math.hypot(wantX, wantZ),
      over = Math.max(1, long),
      heavy = (ball.r - SMALLEST) / (1.1 - SMALLEST),
      weight = Math.min(1.2, heavy),
      top = FAST[0] + (FAST[1] - FAST[0]) * weight,
      follow = FOLLOW[0] + (FOLLOW[1] - FOLLOW[0]) * weight,
      isPushed = long > 0.05,
      rate = isPushed ? follow : COAST,
      fade = -rate * dt,
      share = 1 - Math.exp(fade),
      aimX = (wantX / over) * top,
      aimZ = (wantZ / over) * top;
    ball.vx += (aimX - ball.vx) * share;
    ball.vz += (aimZ - ball.vz) * share;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed < 0.2) return;
    const reach = ball.r * 0.72,
      // 첫 머리는 자리까지 곧장 굴리기만 해도 꼭 맞게 크고, 맞은 뒤에는 천천히 큰다
      eager = ball.r < this.wish.r ? FIRST_PACK : PACK * 0.3,
      pack = this.stage === 0 ? eager : PACK * this.luck,
      more = this.field.scoop(ball.x, ball.z, reach) * pack;
    this.grow(more);
  }

  // 눈이 붙는 정도의 배수: 운 좋게 빨리 큰 덩이에는 덜, 운 나쁘게 더딘 덩이에는 더 붙어 판마다 걸리는 시간이 고르다
  private get luck(): number {
    const { spent, ball } = this,
      grown = ball.r - SMALLEST;
    // 오래 걸린 덩이가 이미 너무 크면 거의 붙지 않는다 — 서툰 손이 끝없이 불어나지 않게
    if (spent > PATIENT) return this.size > 0 ? 0.2 : HELP;
    if (grown > spent * PACE.fast) return PACE.less;
    return grown < spent * PACE.slow ? PACE.more : 1;
  }

  private grow(more: number) {
    const squared = this.ball.r ** 2 + more,
      least = Math.max(0.01, squared),
      r = Math.sqrt(least);
    this.ball.r = clamp(r, SMALLEST, BIGGEST);
  }

  // 눈이 떨어진다: share 만큼 부피가 아니라 넓이로 줄어 눈에 보이게 작아진다
  private crash(by: "block" | "dog" | "plow", share: number, x: number, z: number) {
    if (this.safe > 0) return;
    this.safe = 0.7;
    if (this.clock < LEARNING) {
      this.news.push({ type: "bump", x, z, power: 1 });
      return;
    }
    this.misses += 1;
    const before = this.ball.r;
    // 자주 박는 손에는 덜 떨어진다
    const gentle = 1 + this.misses * 0.02,
      lost = (this.ball.r ** 2 * share) / gentle;
    this.grow(-lost);
    this.news.push({ type: "crash", by, x, z, before });
  }

  // 겉에 닿으면 밀어내고 튕긴다. 박은 빠르기를 돌려준다(닿지 않았으면 0)
  private bounce(nx: number, nz: number, deep: number, spring = 0.5): number {
    const { ball } = this;
    ball.x += nx * deep;
    ball.z += nz * deep;
    const into = -(ball.vx * nx + ball.vz * nz);
    if (into <= 0) return 0;
    const back = into * (1 + spring) + 0.4;
    ball.vx += nx * back;
    ball.vz += nz * back;
    return into;
  }

  private hit(nx: number, nz: number, deep: number) {
    const { ball } = this,
      power = this.bounce(nx, nz, deep),
      x = ball.x - nx * ball.r,
      z = ball.z - nz * ball.r;
    if (power > HARD) {
      const harder = 0.22 + (power - HARD) * 0.08,
        share = Math.min(0.42, harder);
      this.crash("block", share, x, z);
      return;
    }
    const soft = power / HARD;
    if (power > 0.5) this.news.push({ type: "bump", x, z, power: soft });
  }

  private meetBlocks() {
    const { ball } = this,
      // 작은 눈덩이 위에서도 벌린 팔이 나무에 닿지 않게
      reach = Math.max(ball.r, 0.52);
    const overX = Math.abs(ball.x) + reach - EDGE.x,
      overZ = Math.abs(ball.z) + reach - EDGE.z;
    const inX = -Math.sign(ball.x),
      inZ = -Math.sign(ball.z);
    if (overX > 0) this.hit(inX, 0, overX);
    if (overZ > 0) this.hit(0, inZ, overZ);
    for (const block of this.town.blocks) {
      const gap = blockGap(block, ball.x, ball.z) - reach;
      if (gap >= 0) continue;
      const away = outward(block, ball);
      if (block.hasSnow && ball.r >= CAR_NEED) {
        block.hasSnow = false;
        this.bounce(away.x, away.z, -gap, 0.2);
        this.grow(CAP);
        this.news.push({ type: "cap", block });
        continue;
      }
      this.hit(away.x, away.z, -gap);
    }
    // 세운 눈사람과 기다리는 몸통
    for (const [i, one] of this.standing().entries()) {
      const isWaiting = i === this.stage,
        away = headingFrom(one, ball),
        isDone = this.built[i].length > 1,
        // 다 선 눈사람은 나뭇가지 팔이 있다
        gap = away.far - one.r - reach - (isDone ? 0.3 : 0.12);
      if (gap >= 0 || (isWaiting && this.size === 0)) continue;
      if (isWaiting) this.bounce(away.x, away.z, -gap, 0.3);
      else this.hit(away.x, away.z, -gap);
    }
  }

  private meetThings() {
    const { ball } = this;
    for (const thing of this.town.things) {
      if (thing.isTaken) continue;
      const away = headingFrom(thing, ball),
        isPrize = this.canTake(thing),
        // 못 붙이는 것은 모양의 끝까지 닿지 않게 넓게 막는다
        size = isPrize ? 0.2 + thing.size * 0.16 : SPAN[thing.size],
        reach = ball.r * (isPrize ? 0.8 : 0.92);
      const gap = away.far - size - reach;
      if (gap >= 0) continue;
      if (isPrize) {
        thing.isTaken = true;
        this.grow(STICK[thing.size]);
        this.news.push({ type: "stick", thing });
        continue;
      }
      this.hit(away.x, away.z, -gap);
    }
  }

  private meetOthers() {
    const { ball, dog, plow } = this;
    const toDog = headingFrom(ball, dog),
      gap = toDog.far - ball.r - 0.42;
    if (gap < 0 && dog.isDashing) {
      dog.bounceOff(toDog.x, toDog.z);
      ball.vx -= toDog.x * 2.4;
      ball.vz -= toDog.z * 2.4;
      this.crash("dog", 0.3, dog.x, dog.z);
    } else if (gap < 0) dog.nudge(toDog.x, toDog.z, -gap);
    if (!plow.isRunning) return;
    const reach = Math.max(ball.r, 0.52),
      room = blockGap(plow.shape, ball.x, ball.z) - reach;
    if (room >= 0) return;
    // 치인 눈덩이는 길 밖으로 튕겨 나간다
    const across = ball.z - plow.z,
      side = Math.sign(across) || 1,
      out = plow.shape.halfZ + plow.shape.r + reach + 0.05;
    ball.z = plow.z + side * out;
    ball.vz = side * 4.6;
    ball.vx = plow.way * 2;
    this.crash("plow", 0.42, ball.x, plow.z);
  }

  private melt(dt: number) {
    const { ball } = this;
    this.melting = null;
    for (const sunny of this.town.sunny) {
      const far = distance(ball, sunny);
      if (far < sunny.r + 0.1) this.melting = sunny.kind;
    }
    const spotted = this.melting ? MELT[this.melting] : 0,
      // 오래 헤매면 해가 구름에 가려 덜 녹지만, 너무 큰 것은 늘 빨리 녹는다
      cooling = 1 - this.spent / COOL,
      eased = Math.max(0.1, cooling),
      hot = this.size > 0 ? 3 : eased,
      sunny = this.isThaw ? THAW * hot * (ball.r - SMALLEST) : 0,
      rate = spotted + sunny,
      lost = rate * dt;
    if (lost === 0) return;
    this.grow(-lost);
  }

  private meetSite() {
    const { ball, site, size, wish } = this,
      far = distance(ball, site),
      near = Math.max(RING, this.touch) + 0.15;
    if (far > near) {
      this.isInRing = false;
      return;
    }
    if (size !== 0) {
      if (!this.isInRing) this.news.push({ type: "wrong", isBig: size > 0 });
      this.isInRing = true;
      return;
    }
    if (far > this.touch) return;
    this.isInRing = false;
    const from = { x: ball.x, z: ball.z },
      off = ball.r - wish.r,
      isExact = Math.abs(off) <= EXACT,
      isDone = this.placed === site.wishes.length - 1;
    this.leap = { since: 0, from, r: ball.r, wish, site: this.stage };
    this.news.push({ type: "place", wish, site: this.stage, isExact, isDone });
    this.built[this.stage].push(ball.r);
    // 온 쪽으로 되돌아 뛴다: 자리 둘레는 비어 있다
    const back = far > 0.3 ? far : Math.hypot(ball.vx, ball.vz) || 1,
      wayX = far > 0.3 ? ball.x - site.x : -ball.vx,
      wayZ = far > 0.3 ? ball.z - site.z : -ball.vz,
      out = 2.45;
    const x = site.x + (wayX / back) * out,
      z = site.z + (wayZ / back) * out,
      mostX = EDGE.x - 0.7,
      mostZ = EDGE.z - 0.7;
    ball.x = clamp(x, -mostX, mostX);
    ball.z = clamp(z, -mostZ, mostZ);
    ball.vx = 0;
    ball.vz = 0;
    ball.r = SMALLEST;
  }

  private fly(leap: Leap, dt: number) {
    leap.since += dt;
    if (leap.since < HOP) return;
    this.leap = null;
    this.safe = 0.8;
    this.spent = 0;
    this.placed += 1;
    this.news.push({ type: "land" });
    if (this.placed < this.site.wishes.length) return;
    this.placed = 0;
    this.stage += 1;
    this.refill();
    if (this.stage < this.town.sites.length) return;
    this.isClear = true;
    this.news.push({ type: "clear" });
  }

  // 눈사람을 세우면 멀리 있는 붙을 것이 다시 놓인다
  private refill() {
    const { ball } = this;
    for (const thing of this.town.things) {
      const far = distance(ball, thing);
      if (far > 5) thing.isTaken = false;
    }
  }

  private moveOthers(dt: number) {
    const { dog, plow, ball } = this,
      isAwake = this.stage >= 1 && !this.leap;
    if (dog.step(dt, ball, isAwake, (spot) => this.keepOff(spot))) {
      this.news.push({ type: "growl" });
    }
    const isDriving = this.stage >= 2;
    if (plow.step(dt, isDriving)) this.news.push({ type: "honk" });
    if (plow.isRunning) this.field.plow(plow.x);
  }

  // 강아지가 물건을 뚫지 않게 밀어낸다. 막혔으면 true
  private keepOff(spot: Spot): boolean {
    let isStuck = false;
    const push = (nx: number, nz: number, deep: number) => {
      spot.x += nx * deep;
      spot.z += nz * deep;
      isStuck = true;
    };
    const { plow } = this,
      cars = plow.isRunning ? [plow.shape] : [];
    for (const block of [...this.town.blocks, ...cars]) {
      const gap = blockGap(block, spot.x, spot.z) - 0.42;
      if (gap >= 0) continue;
      const away = outward(block, spot);
      push(away.x, away.z, -gap);
    }
    for (const one of this.standing()) {
      const away = headingFrom(one, spot),
        gap = away.far - one.r - 0.75;
      if (gap < 0) push(away.x, away.z, -gap);
    }
    const overX = Math.abs(spot.x) + 0.5 - EDGE.x,
      overZ = Math.abs(spot.z) + 0.5 - EDGE.z;
    const inX = -Math.sign(spot.x),
      inZ = -Math.sign(spot.z);
    if (overX > 0) push(inX, 0, overX);
    if (overZ > 0) push(0, inZ, overZ);
    return isStuck;
  }
}

/* ─── 내부 ─────────────────────────── */

// from 에서 to 로 가는 쪽과 거리
function headingFrom(from: Spot, to: Spot): Spot & { far: number } {
  const apart = distance(from, to),
    far = Math.max(0.01, apart);
  return { x: (to.x - from.x) / far, z: (to.z - from.z) / far, far };
}

// 물건에서 그 자리로 밀어내는 쪽
function outward(block: Block, spot: Spot): Spot {
  const dx = spot.x - block.x,
    dz = spot.z - block.z,
    // 네모 안에서 가장 가까운 자리
    nearX = block.x + clamp(dx, -block.halfX, block.halfX),
    nearZ = block.z + clamp(dz, -block.halfZ, block.halfZ),
    away = headingFrom({ x: nearX, z: nearZ }, spot);
  if (away.far > 0.01) return away;
  const side = Math.sign(dz) || 1;
  return { x: 0, z: side };
}

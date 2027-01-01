import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";

import { Dog } from "./dog";
import { Field } from "./field";
import { distance } from "./math";
import { Sweeper } from "./sweeper";
import type { Site, Spot, Town, Wear, WearKind, Wish } from "./town";
import { EDGE, FIRST, GROWTH, isMelting, layTown } from "./town";

// 한 판: 눈덩이가 흰 눈 위를 구르면 커지고, 눈 없는 데서는 녹고, 딱 맞는 크기로 자리에 닿으면 눈사람이 된다. 그림은 모른다

/** 새 눈덩이 · 가장 큰 눈덩이의 반지름(m) */
export const SMALLEST = 0.3,
  BIGGEST = 1.2;
/** 바라는 크기에서 이만큼 어긋나도 된다 · 딱 맞음(m) */
const FIT = 0.03,
  EXACT = 0.012;
/** 틀릴 때마다 넓어지는 크기 · 그 한도(m) — 틀린 손만 돕는다 */
const MERCY = 0.03,
  MOST_MERCY = 0.12;
/** 첫 눈사람은 이만큼 더 받아 준다(m) */
const LEARNING = 0.03;
/** 한 덩이를 이보다(초) 오래 굴리면 1초마다 이만큼(m) 더 받아 준다 · 그 한도 */
const PATIENT = 14,
  WIDEN = 0.02,
  MOST_LATE = 0.3;
/** 눈덩이가 눈을 쓸어 담는 너비(반지름의 몫) */
const SCOOP = 0.72;
/** 눈 1m² 가 보태는 반지름의 제곱 — 곧게 1m 굴리면 반지름이 GROWTH 만큼 는다 */
const PACK = GROWTH / (SCOOP * 0.84);
/** 눈 없는 데서 1초에 줄어드는 반지름(m) */
export const MELT = 0.07;
/** 눈덩이가 자리로 올라가는 시간(초) */
export const HOP = 0.8;
/** 가장 빠를 때(작은 것·큰 것, m/s) · 손을 따라가는 빠르기 · 손을 떼면 느려지는 빠르기 */
const FAST = [3.9, 3.0] as const,
  FOLLOW = [3.6, 1.8] as const,
  COAST = 1.1;
/** 줄 것을 줍는 거리(눈덩이 겉에서, m) · 다른 것과 부딪히는 반지름(m) */
const GRAB = 0.22,
  DOG = 0.42,
  MAN = 0.5;

/** 일어난 일 */
export type Happening =
  | { type: "bump"; x: number; z: number; power: number }
  | { type: "take"; wear: Wear }
  | { type: "over" }
  | { type: "wrong"; isBig: boolean }
  | { type: "place"; isExact: boolean }
  | { type: "land"; site: number; isDone: boolean }
  | { type: "dig" }
  | { type: "yelp" }
  | { type: "sweep" }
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
  readonly sweeper: Sweeper;
  readonly ball: Ball;
  /** 세운 눈사람 수 */
  stage = 0;
  /** 지금 자리에 놓은 덩이 수 */
  placed = 0;
  /** 눈사람마다 놓인 크기(몸통, 머리) */
  readonly built: number[][];
  /** 눈사람마다 받은 것 */
  readonly worn: WearKind[][];
  /** 지금 눈덩이에 붙어 있는 것 */
  held: WearKind[] = [];
  leap: Leap | null = null;
  misses = 0;
  clock = 0;
  isClear = false;
  /** 눈 없는 데 있어 녹는 중이다 */
  isMelting = false;
  /** 이 덩이를 굴린 시간(초) · 이 덩이로 틀린 수 */
  private spent = 0;
  private wrongs = 0;
  private isTurnedAway = false;
  private wasFit = false;
  /** 너무 키운 수 가운데 아직 봐주지 않은 것 */
  private owed = 0;
  private yelped = 0;
  private news: Happening[] = [];

  constructor(rng: Rng) {
    this.town = layTown(rng);
    const { start, sites } = this.town,
      last = sites[sites.length - 1],
      side = last.x > 0 ? 1 : -1;
    this.ball = { ...start, vx: 0, vz: 0, r: FIRST };
    this.field = new Field(this.town);
    const home = { x: side * 8, z: EDGE.z - 1.2 };
    this.dog = new Dog(rng, home);
    this.sweeper = new Sweeper(this.town);
    this.built = sites.map(() => []);
    this.worn = sites.map(() => []);
  }

  get site(): Site {
    const last = this.town.sites.length - 1;
    return this.town.sites[Math.min(last, this.stage)];
  }

  /** 지금 바라는 크기 */
  get wish(): Wish {
    return this.site.wishes[Math.min(1, this.placed)];
  }

  /** 받아 주는 크기의 끝 둘(m) */
  get band(): { low: number; high: number } {
    const learning = this.stage === 0 ? LEARNING : 0,
      owed = this.wrongs * MERCY,
      wrong = Math.min(MOST_MERCY, owed),
      waited = (this.spent - PATIENT) * WIDEN,
      late = clamp(waited, 0, MOST_LATE),
      wide = FIT + learning + wrong + late;
    return { low: this.wish.r - wide, high: this.wish.r + wide };
  }

  /** 지금 크기: 작다(-1) · 맞다(0) · 크다(1) */
  get size(): -1 | 0 | 1 {
    const { low, high } = this.band;
    if (this.ball.r < low) return -1;
    return this.ball.r > high ? 1 : 0;
  }

  /** 자리 가운데에 이만큼 다가오면 올라간다(m): 머리는 몸통에 닿을 때 */
  get touch(): number {
    const last = this.built.length - 1,
      at = Math.min(this.stage, last),
      [body] = this.built[at];
    return body ? body + this.ball.r + 0.25 : 0.8;
  }

  /** dt 초를 굴린다. (wantX, wantZ): 손이 끄는 쪽(길이 1까지) */
  step(dt: number, wantX: number, wantZ: number): Happening[] {
    this.news = [];
    if (this.isClear) return this.news;
    this.clock += dt;
    this.spent += dt;
    const hush = this.yelped - dt;
    this.yelped = Math.max(0, hush);
    this.moveOthers(dt);
    if (this.leap) {
      this.fly(this.leap, dt);
      return this.news;
    }
    this.roll(dt, wantX, wantZ);
    this.melt(dt);
    this.watch();
    this.keepIn();
    this.meetSnowmen();
    this.meetOthers();
    this.meetWears();
    this.meetSite();
    return this.news;
  }

  /* ─── 내부 ─────────────────────────── */

  private roll(dt: number, wantX: number, wantZ: number) {
    const { ball } = this;
    const long = Math.hypot(wantX, wantZ),
      over = Math.max(1, long),
      heavy = (ball.r - SMALLEST) / (BIGGEST - SMALLEST),
      weight = clamp(heavy, 0, 1),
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
    if (Math.hypot(ball.vx, ball.vz) < 0.2) return;
    const reach = ball.r * SCOOP,
      more = this.field.scoop(ball.x, ball.z, reach) * PACK,
      squared = ball.r ** 2 + more,
      r = Math.sqrt(squared);
    ball.r = Math.min(BIGGEST, r);
  }

  private melt(dt: number) {
    const { ball, town } = this;
    this.isMelting = isMelting(town, ball.x, ball.z) && ball.r > SMALLEST;
    if (!this.isMelting) return;
    const r = ball.r - MELT * dt;
    ball.r = Math.max(SMALLEST, r);
  }

  // 맞던 크기를 지나쳐 너무 커졌으면 틀린 것이다. 녹이러 가면 그만큼 봐준다
  private watch() {
    const { size } = this;
    if (size > 0 && this.wasFit) {
      this.misses += 1;
      this.owed += 1;
      this.news.push({ type: "over" });
    }
    this.wasFit = size === 0;
    if (!this.isMelting) return;
    this.wrongs += this.owed;
    this.owed = 0;
  }

  // 겉에 닿으면 밀어내고 튕긴다. 박은 빠르기를 돌려준다
  private bounce(nx: number, nz: number, deep: number, spring = 0.4): number {
    const { ball } = this;
    ball.x += nx * deep;
    ball.z += nz * deep;
    const into = -(ball.vx * nx + ball.vz * nz);
    if (into <= 0) return 0;
    const back = into * (1 + spring) + 0.3;
    ball.vx += nx * back;
    ball.vz += nz * back;
    return into;
  }

  private bump(nx: number, nz: number, deep: number) {
    const { ball } = this,
      into = this.bounce(nx, nz, deep),
      hard = into / 3,
      power = Math.min(1, hard),
      x = ball.x - nx * ball.r,
      z = ball.z - nz * ball.r;
    if (into > 0.6) this.news.push({ type: "bump", x, z, power });
  }

  private keepIn() {
    const { ball } = this,
      // 작은 눈덩이 위에서도 벌린 팔이 울타리에 닿지 않게
      reach = Math.max(ball.r, 0.52),
      overX = Math.abs(ball.x) + reach - EDGE.x,
      overZ = Math.abs(ball.z) + reach - EDGE.z,
      inX = -Math.sign(ball.x),
      inZ = -Math.sign(ball.z);
    if (overX > 0) this.bump(inX, 0, overX);
    if (overZ > 0) this.bump(0, inZ, overZ);
  }

  // 다 선 눈사람은 부딪히면 튕긴다(짓는 중인 자리는 meetSite 가 본다)
  private meetSnowmen() {
    for (let i = 0; i < this.stage; i += 1) {
      const [body] = this.built[i],
        away = headingFrom(this.town.sites[i], this.ball),
        // 나뭇가지 팔까지
        gap = away.far - body - this.ball.r - 0.3;
      if (gap < 0) this.bump(away.x, away.z, -gap);
    }
  }

  private meetOthers() {
    const { ball, dog, sweeper } = this,
      toDog = headingFrom(ball, dog),
      gap = toDog.far - ball.r - DOG;
    if (gap < 0) {
      dog.nudge(toDog.x, toDog.z, -gap);
      if (this.yelped === 0) this.news.push({ type: "yelp" });
      this.yelped = 1.2;
    }
    if (sweeper.state !== "work") return;
    const away = headingFrom(sweeper, ball),
      room = away.far - ball.r - MAN;
    if (room >= 0) return;
    this.bump(away.x, away.z, -room);
    sweeper.bump();
  }

  private meetWears() {
    const { ball } = this;
    for (const wear of this.town.wears) {
      if (wear.isTaken || distance(ball, wear) > ball.r + GRAB) continue;
      wear.isTaken = true;
      this.held.push(wear.kind);
      this.news.push({ type: "take", wear });
    }
  }

  private meetSite() {
    const { ball, site, size, wish, touch } = this,
      away = headingFrom(site, ball);
    if (size !== 0) {
      // 크기가 안 맞으면 들어가지 못하고 튕겨 난다
      const stop = touch + 0.2,
        deep = stop - away.far;
      if (deep < -0.8) this.isTurnedAway = false;
      if (deep <= 0) return;
      this.bounce(away.x, away.z, deep, 0.6);
      if (this.isTurnedAway) return;
      this.isTurnedAway = true;
      this.news.push({ type: "wrong", isBig: size > 0 });
      // 너무 큰 것은 커진 순간에 이미 셌다
      if (size > 0) return;
      this.wrongs += 1;
      this.misses += 1;
      return;
    }
    if (away.far > touch) return;
    const from = { x: ball.x, z: ball.z },
      off = ball.r - wish.r,
      at = this.stage;
    this.leap = { since: 0, from, r: ball.r, wish, site: at };
    this.built[at].push(ball.r);
    for (const kind of this.held) if (!this.worn[at].includes(kind)) this.worn[at].push(kind);
    this.held = [];
    const isExact = Math.abs(off) <= EXACT;
    this.news.push({ type: "place", isExact });
    // 새 눈덩이는 온 쪽에 놓인다: 거기는 이미 지나온 길이다
    const out = 2.5,
      mostX = EDGE.x - 0.7,
      mostZ = EDGE.z - 0.7,
      x = site.x + away.x * out,
      z = site.z + away.z * out;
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
    this.spent = 0;
    this.wrongs = 0;
    this.owed = 0;
    this.wasFit = false;
    this.isTurnedAway = false;
    this.placed += 1;
    const isDone = this.placed >= this.site.wishes.length;
    this.news.push({ type: "land", site: leap.site, isDone });
    if (!isDone) return;
    this.placed = 0;
    this.stage += 1;
    if (this.stage < this.town.sites.length) return;
    this.isClear = true;
    this.news.push({ type: "clear" });
  }

  // 마지막 눈사람을 지을 때 강아지와 눈 치우는 사람이 나온다
  private moveOthers(dt: number) {
    const { dog, sweeper, ball, field } = this,
      isLast = this.stage >= this.town.sites.length - 1 && !this.leap,
      near = { x: ball.x + ball.vx * 0.7, z: ball.z + ball.vz * 0.7 };
    if (dog.step(dt, near, isLast, field)) this.news.push({ type: "dig" });
    if (sweeper.step(dt, isLast, field)) this.news.push({ type: "sweep" });
  }
}

/* ─── 내부 ─────────────────────────── */

// from 에서 to 로 가는 쪽과 거리
function headingFrom(from: Spot, to: Spot): Spot & { far: number } {
  const apart = distance(from, to),
    far = Math.max(0.01, apart);
  return { x: (to.x - from.x) / far, z: (to.z - from.z) / far, far };
}

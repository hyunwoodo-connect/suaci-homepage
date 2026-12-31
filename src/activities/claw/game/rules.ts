import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import { TARGET } from "../goal";

// 인형 뽑기의 규칙(그림을 모른다). 가로 한 줄 위의 놀이다: 수레를 끌면 줄 끝의 몸이 진자처럼 흔들리고,
// 놓으면 그때의 빠르기로 날아 떨어진다. 배에 붙은 인형은 크게 흔들리면 하나씩 떨어진다.
// 통은 늘 오른쪽(+)에 있다 — 판마다 왼쪽·오른쪽을 뒤집는 것은 flip 을 받아 화면이 한다

/** 인형의 가운데가 놓이는 자리(m): 왼쪽 끝 · 오른쪽 끝 */
export const FIELD = { left: -1.02, right: 0.2 } as const;
/** 수레가 가는 끝 · 몸이 가는 끝(양옆에 붙은 인형이 벽에 닿기 전)과 가장 오른쪽에 떨어지는 자리 */
export const RAIL = { left: -0.72, right: 0.86 } as const;
/** 몸이 가는 끝 */
export const BODY = { left: -0.82, right: 0.8, dive: 0.22 } as const;
/** 배출구: 가운데와 반너비. 이보다 오른쪽에서 놓으면 몸은 그대로 있고 인형만 놓는다 */
export const CHUTE = { x: 0.7, half: 0.27, from: 0.38 } as const;
/** 문이 생기기 전에는 이만큼 비껴도 통에 든다(반너비, m) */
const KIND_HALF = 0.3;
/** 줄이 매달린 높이 · 다 감은 줄에서 허리까지 · 인형 더미에 빠질 때 허리의 높이 · 배출구 입의 높이(m) */
export const HIGH = { rail: 3.75, rope: 1.4, pile: 1.1, mouth: 0.62 } as const;
/** 한 번에 품는 가장 많은 수 */
export const ROOM = 3;
/** 마지막 큰 곰의 값: 이만큼 남으면 그 하나만 남는다 */
const LAST = 5;
/** 판이 바뀌는 점수: 더미가 돈다 · 배출구 문 · 옆 기계 고양이 · 마지막 큰 곰 */
export const STAGES = [0, 5, 10, 14, TARGET - LAST] as const;
/** 마지막 큰 곰의 판 */
export const FINALE = STAGES.length - 1;

const GRAVITY = 11;
/** 휙휙 끌어도 이보다 크게 흔들리지 않는다: 줄이 뻣뻣해지는 기울기와 넘지 못하는 기울기(rad) */
const SWAY = { stiff: 0.24, most: 0.42 } as const;
/** 줄은 길어도 짧은 줄처럼 빨리 흔들린다 */
const SPRY = 1.47;
/** 배출구 문이 여닫히는 한 바퀴와 그 가운데 열려 있는 시간(초) */
const DOOR = { round: 3.3, open: 2.4 } as const;
/** 배로 덮치는 반너비(m) */
const REACH = 0.18;
/** 선인장에 찔리는 반너비(m) */
const STING = 0.15;
/** 품에서 놓은 인형이 몸의 빠르기를 이만큼 이어받는다 */
const TOSS = 0.7;
/** 첫 손짓은 멀리 떨어져도 가까운 것이 붙는다 */
const FIRST_REACH = 0.9;
/** 더미에 파묻힌 시간 · 줄을 다 감는 시간(초) */
const DIP = 0.45,
  REEL = 1.4;
/** 인형이 버티는 기울기(rad) · 넘으면 풀리는 빠르기 */
const HOLD = 0.12,
  LOOSEN = 18;
/** 수레의 가장 빠른 빠르기 · 줄을 감는 동안의 것(m/s) */
const FASTEST = 3.4,
  SLOWEST = 0.8;
/** 더미 한 바퀴의 길이(m): 양 끝은 기계 속으로 들어가 보이지 않는다 */
const LAP = 1.95;
/** 앞줄과 뒷줄에 네 자리씩: 한 줄에서 옆 인형과의 사이(m) */
const EACH_ROW = 4,
  PITCH = LAP / EACH_ROW;
/** 여덟 자리 가운데 비워 두는 수 */
const EMPTY = 3;
/** 빈자리에 새 인형이 솟는 데 걸리는 시간(초) */
const REFILL = 4;
/** 판마다 새로 나올 반짝이는 것의 수 */
const GOLDS = [0, 1, 0, 0, 0] as const;
/** 고양이: 다시 올 때까지 · 내려와 채 가기까지(초) */
const CAT = { rest: 3.5, reach: 1.7 } as const;

/** 인형: 작은 것 · 큰 것(무겁다) · 반짝이는 것 · 선인장 · 마지막 큰 곰 */
export type Kind = "small" | "big" | "gold" | "cactus" | "king";

/** 인형의 값 */
export const WORTH: Record<Kind, number> = { small: 1, big: 3, gold: 5, cactus: 0, king: LAST };

/** 인형의 반너비(m) — 더미의 사이와 붙는 자리가 이 값으로 떨어져 있다 */
export const HALF: Record<Kind, number> = {
  small: 0.196,
  big: 0.26,
  gold: 0.215,
  cactus: 0.218,
  king: 0.36,
};

/** 배로 덮치는 반너비(m): 몸집이 큰 인형은 가장자리만 덮쳐도 붙는다 */
export function reachOf(kind: Kind): number {
  const wider = HALF[kind] - HALF.small;
  return REACH + wider * 0.9;
}

/** 더미 위의 인형 하나 */
export interface Toy {
  id: number;
  kind: Kind;
  /** 생김새(0..5) */
  look: number;
  /** 더미의 몇째 자리(0..7) — 짝수는 앞줄, 홀수는 뒷줄 */
  seat: number;
  /** 더미를 따라 잰 자리(m) */
  spot: number;
  /** 솟아오르기까지 남은 시간(초). 0 이면 잡을 수 있다 */
  wait: number;
}

/** 놓았거나 놓쳐서 떨어지는 인형 */
export interface Falling {
  toy: Toy;
  x: number;
  vx: number;
  left: number;
  /** 손을 놓아 떨어뜨렸다(아니면 흔들려 놓쳤다) */
  isThrown: boolean;
}

/** 몸의 때: 매달림 → 떨어짐 → 파묻힘 → 올라옴 */
export type Phase = "hang" | "fall" | "dip" | "rise";

/** 일어난 일 */
export type Happening =
  | { type: "drop" }
  | { type: "splash"; x: number; toys: Toy[] }
  | { type: "miss"; x: number }
  | { type: "ouch"; x: number; lost: Toy[] }
  | { type: "throw"; toys: Toy[] }
  | { type: "empty" }
  | { type: "slip"; toy: Toy }
  | { type: "in"; toy: Toy; combo: number }
  | { type: "out"; toy: Toy; x: number; isShut: boolean }
  | { type: "wall" }
  | { type: "stage"; stage: number }
  | { type: "cat"; toy: Toy }
  | { type: "steal"; toy: Toy }
  | { type: "clear" };

/** 한 판 */
export class Crane {
  /** 화면에서 통이 있는 쪽: 1 오른쪽, -1 왼쪽 */
  readonly flip: 1 | -1;
  phase: Phase = "hang";
  /** 수레의 자리와 빠르기 */
  cart = 0;
  cartSpeed = 0;
  /** 줄의 기울기(rad, 오른쪽이 +)와 빠르기 · 길이 */
  angle = 0;
  swing = 0;
  rope: number = HIGH.rope;
  /** 몸(허리 고리)의 자리와 빠르기 */
  x = 0;
  y: number = HIGH.rail - HIGH.rope;
  vx = 0;
  vy = 0;
  /** 품에 붙은 인형 · 떨어지는 인형 · 더미 위의 인형 */
  held: Toy[] = [];
  falling: Falling[] = [];
  toys: Toy[] = [];
  /** 붙은 힘(1 → 0) */
  grip = 1;
  /** 더미가 돈 거리(m) */
  turned = 0;
  score = 0;
  stage = 0;
  time = 0;
  misses = 0;
  combo = 0;
  bestCombo = 0;
  /** 고양이가 노리는 인형과 내려온 정도(0..1) */
  cat: { toy: Toy; reach: number } | null = null;
  private catRest = 1.5;
  private pause = 0;
  /** 바로 앞에 덮친 자리 */
  private lastDive = 9;
  /** 이번 판에 아직 나올 반짝이는 것·큰 것의 수 */
  private golds = 0;
  private bigs = 0;
  private dives = 0;
  /** 한 번이라도 넣었나: 그 전에는 선인장이 없다 */
  private hasPut = false;
  /** 더미가 놓인 어긋남 · 뒷줄이 앞줄과 어긋난 정도 */
  private readonly shift: number;
  private readonly stagger: number;
  private nextId = 0;
  private doorTime = 0;
  /** 더미가 도는 쪽 */
  private readonly way: 1 | -1;

  constructor(private readonly rng: Rng) {
    this.flip = rng() < 0.5 ? 1 : -1;
    this.way = rng() < 0.5 ? 1 : -1;
    this.shift = rng() * PITCH;
    this.stagger = 0.35 + rng() * 0.3;
    this.fill();
  }

  get isClear(): boolean {
    return this.score >= TARGET;
  }

  /** 배출구 문이 열린 정도(0..1). after 초 뒤의 것도 잰다 */
  doorAt(after = 0): number {
    if (this.stage < 2) return 1;
    const at = (this.doorTime + after) % DOOR.round,
      closing = DOOR.open - at,
      edge = Math.min(at, closing) / 0.16,
      open = Math.min(1, edge);
    return Math.max(0, open);
  }

  /** 더미가 도는 빠르기(m/s) */
  get beltSpeed(): number {
    return [0, 0.16, 0.2, 0.24, 0][this.stage] * this.way;
  }

  /** 그 인형이 after 초 뒤에 있는 x */
  xOf(toy: Toy, after = 0): number {
    const along = toy.spot + this.turned + this.beltSpeed * after,
      lap = ((along % LAP) + LAP) % LAP;
    return FIELD.left - (LAP - (FIELD.right - FIELD.left)) / 2 + lap;
  }

  /** 지금 잡을 수 있나(다 솟았고, 기계 속으로 들어가지 않았다) */
  canCatch(toy: Toy): boolean {
    const x = this.xOf(toy);
    return toy.wait <= 0 && x > FIELD.left - 0.03 && x < FIELD.right + 0.03;
  }

  /** 품에 인형이 있고 배출구 위인가: 놓으면 몸이 아니라 인형이 떨어진다 */
  get isOverChute(): boolean {
    return this.x > CHUTE.from;
  }

  /** 지금 놓으면 닿는 x 와 걸리는 시간 */
  aimed(): { x: number; after: number } {
    const speed = this.bodySpeed(),
      isThrow = this.isOverChute,
      floor = isThrow ? HIGH.mouth : HIGH.pile,
      above = this.y - floor,
      height = Math.max(0.05, above),
      squared = (2 * height) / GRAVITY,
      after = Math.sqrt(squared),
      far = this.x + speed * after;
    if (isThrow) return { x: this.x + speed * TOSS * after, after };
    const capped = Math.min(BODY.dive, far);
    return { x: Math.max(BODY.left, capped), after };
  }

  /** after 초 뒤 x 에 떨어지면 선인장에 찔리나 */
  stingAt(x: number, after: number): boolean {
    return this.toys.some((toy) => {
      const away = this.xOf(toy, after) - x,
        off = Math.abs(away);
      return toy.kind === "cactus" && this.canCatch(toy) && off < STING;
    });
  }

  /** 지금 놓으면 통에 들어가나(문까지 본다) */
  get isLinedUp(): boolean {
    if (!this.isOverChute || this.held.length === 0) return false;
    const { x, after } = this.aimed(),
      away = x - CHUTE.x,
      off = Math.abs(away);
    return off < this.mouthHalf * 0.8 && this.doorAt(after) > 0.5;
  }

  /** 통이 받아 주는 반너비(m) */
  get mouthHalf(): number {
    return this.stage < 2 ? KIND_HALF : CHUTE.half;
  }

  /** 손을 뗐다 */
  release(): Happening[] {
    if (this.phase !== "hang" || this.isClear) return [];
    this.vx = this.bodySpeed();
    if (this.isOverChute) {
      if (this.held.length === 0) return [{ type: "empty" }];
      const toys = this.held;
      this.held = [];
      const { after } = this.aimed(),
        middle = (toys.length - 1) / 2;
      toys.forEach((toy, i) => {
        const x = this.x + (i - middle) * 0.07;
        const vx = this.vx * TOSS,
          left = after + i * 0.07;
        this.falling.push({ toy, x, vx: vx, left: left, isThrown: true });
      });
      this.grip = 1;
      return [{ type: "throw", toys }];
    }
    this.phase = "fall";
    this.vy = 0;
    return [{ type: "drop" }];
  }

  /** dt 초를 보낸다. aim: 수레가 가려는 x */
  advance(dt: number, aim: number): Happening[] {
    const out: Happening[] = [];
    if (this.isClear) return out;
    this.time += dt;
    if (this.stage >= 2) this.doorTime += dt;
    this.turned += this.beltSpeed * dt;
    this.driveCart(dt, aim);
    if (this.phase === "hang" || this.phase === "rise") this.swingBody(dt, out);
    else if (this.phase === "fall") this.fallBody(dt, out);
    else this.waitInPile(dt);
    this.dropToys(dt, out);
    this.regrow(dt);
    if (this.stage === FINALE) this.keepKing();
    else if (this.stage >= 3) this.prowl(dt, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  private bodySpeed(): number {
    const along = this.rope * this.swing * Math.cos(this.angle);
    return this.cartSpeed + along;
  }

  private get load(): number {
    return this.held.filter((toy) => toy.kind === "big" || toy.kind === "king").length;
  }

  // 처음 배치: 여덟 자리 가운데 하나를 비우고, 어느 자리에 무엇이 앉는지 판마다 섞는다
  private fill() {
    const seats = shuffled([0, 1, 2, 3, 4, 5, 6, 7], this.rng).slice(EMPTY);
    seats.forEach((seat, i) => {
      const kind = i === 0 ? "big" : "small",
        toy = this.make(kind, seat, 0);
      this.toys.push(toy);
    });
  }

  private spotOf(seat: number): number {
    const paired = seat / 2,
      place = Math.floor(paired),
      late = seat % 2 === 0 ? 0 : this.stagger;
    return this.shift + (place + late) * PITCH;
  }

  private make(kind: Kind, seat: number, wait: number): Toy {
    const id = this.nextId,
      rolled = this.rng() * 6,
      look = Math.floor(rolled),
      spot = this.spotOf(seat);
    this.nextId += 1;
    return { id, kind, look, seat, spot, wait };
  }

  // 비어 있는 자리 하나
  private freeSeat(): number {
    const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((seat) =>
      this.toys.every((toy) => toy.seat !== seat),
    );
    return shuffled(free, this.rng)[0];
  }

  // 새로 솟는 것: 큰 것과 반짝이는 것은 판마다 정해진 수만 나온다
  private pickKind(): Kind {
    const roll = this.rng();
    if (this.hasPut && !this.toys.some(({ kind }) => kind === "cactus")) return "cactus";
    if (this.golds > 0) {
      this.golds -= 1;
      return "gold";
    }
    // 큰 것은 더미와 품을 합쳐 하나씩만: 품에서는 늘 앞자리에 붙는다
    const hasBig = [...this.toys, ...this.held].some((toy) => toy.kind === "big");
    if (this.bigs > 0 && !hasBig && roll > 0.55) {
      this.bigs -= 1;
      return "big";
    }
    return "small";
  }

  // 빈자리 하나에 새 인형이 솟는다. 같은 자리만 덮치면 하나뿐인 선인장이 바로 그 자리로 옮겨 온다
  private replace(toy: Toy, wait = REFILL) {
    const i = this.toys.indexOf(toy);
    if (i < 0) return;
    this.toys.splice(i, 1);
    const moved = this.x - this.lastDive,
      isWorn = Math.abs(moved) < 0.14,
      cactus = this.toys.find((each) => each.kind === "cactus"),
      late = wait + this.rng();
    if (isWorn && cactus) {
      this.toys = this.toys.filter((each) => each !== cactus);
      const moving = this.make("cactus", toy.seat, late);
      this.toys.push(moving);
    }
    const kind = this.pickKind(),
      seat = this.freeSeat(),
      fresh = this.make(kind, seat, late);
    this.toys.push(fresh);
  }

  private isWhole(toy: Toy): boolean {
    const x = this.xOf(toy);
    return x > FIELD.left + 0.12 && x < FIELD.right - 0.16;
  }

  // 마지막 판: 더미가 멎고 비고 큰 곰 하나와 선인장만 남는다. 곰을 놓치면 다른 자리에서 다시 솟는다
  private keepKing() {
    const isKing = ({ kind }: Toy) => kind === "king",
      isThere =
        this.toys.some(isKing) ||
        this.held.some(isKing) ||
        this.falling.some(({ toy }) => isKing(toy));
    if (isThere || this.isClear) return;
    const kings = shuffled([0, 2, 4, 6], this.rng).map((seat) => this.make("king", seat, 0.9)),
      // 기계 속이나 통에 걸리지 않게 다 보이는 자리에만 앉는다
      king = kings.find((toy) => this.isWhole(toy)) ?? kings[0],
      { seat } = king;
    this.toys = [king];
    const beside = (seat + 3) % 8,
      cactus = this.make("cactus", beside, 1.2);
    this.toys.push(cactus);
  }

  private regrow(dt: number) {
    for (const toy of this.toys) {
      const left = toy.wait - dt;
      toy.wait = Math.max(0, left);
    }
  }

  // 떨어지고 파묻힌 동안 수레는 스스로 몸 위로 오고, 줄을 감는 동안은 천천히 간다
  private driveCart(dt: number, wish: number) {
    const isSunk = this.phase === "fall" || this.phase === "dip",
      fastest = this.phase === "rise" ? SLOWEST : FASTEST,
      aim = isSunk ? this.x : wish,
      inside = Math.min(RAIL.right, aim),
      goal = Math.max(RAIL.left, inside),
      rush = (goal - this.cart) * 9,
      capped = Math.min(fastest, rush),
      wanted = Math.max(-fastest, capped),
      change = wanted - this.cartSpeed,
      most = 17 * dt,
      least = Math.max(-most, change),
      step = Math.min(most, least);
    this.cartSpeed += step;
    this.cart += this.cartSpeed * dt;
    this.push = step / dt;
  }

  /** 수레의 가속(m/s²) */
  private push = 0;

  private swingBody(dt: number, out: Happening[]) {
    let reel = 0;
    if (this.phase === "rise") {
      const slack = this.rope - HIGH.rope,
        wound = this.reelSpeed * dt;
      reel = -Math.min(slack, wound);
      this.rope += reel;
      if (this.rope <= HIGH.rope + 0.02) {
        this.rope = HIGH.rope;
        this.phase = "hang";
      }
    }
    // 큰 인형을 안으면 더 크게 흔들리고 늦게 멎는다
    const heavy = 1 + this.load * 0.3,
      beyond = Math.abs(this.angle) - SWAY.stiff,
      stiff = Math.max(0, beyond) * 40,
      calm = 1.1 / heavy + stiff,
      pull = ((-GRAVITY * SPRY) / this.rope) * Math.sin(this.angle),
      drag = (-this.push / this.rope) * Math.cos(this.angle) * 0.62 * heavy;
    this.swing += (pull + drag - calm * this.swing) * dt;
    this.angle += this.swing * dt;
    if (Math.abs(this.angle) > SWAY.most) {
      this.angle = Math.sign(this.angle) * SWAY.most;
      this.swing = 0;
    }
    this.x = this.cart + this.rope * Math.sin(this.angle);
    if (this.x < BODY.left || this.x > BODY.right) {
      const edge = this.x < BODY.left ? BODY.left : BODY.right,
        lean = (edge - this.cart) / this.rope;
      this.angle = Math.asin(lean);
      if (Math.abs(this.swing) > 1.5) out.push({ type: "wall" });
      this.swing *= -0.35;
      this.x = edge;
    }
    this.y = HIGH.rail - this.rope * Math.cos(this.angle);
    this.strain(dt, out);
  }

  // 크게 기울수록 붙은 힘이 풀린다. 다 풀리면 맨 나중에 붙은 것이 떨어진다
  private strain(dt: number, out: Happening[]) {
    if (this.held.length === 0) return;
    const over = Math.abs(this.angle) - HOLD;
    this.grip += over > 0 ? -over * LOOSEN * dt : 0.5 * dt;
    this.grip = Math.min(1, this.grip);
    if (this.grip > 0) return;
    const toy = this.held.pop();
    this.grip = 1;
    if (!toy) return;
    this.misses += 1;
    this.combo = 0;
    const above = this.y - HIGH.mouth,
      height = Math.max(0.05, above),
      squared = (2 * height) / GRAVITY,
      left = Math.sqrt(squared),
      vx = this.bodySpeed();
    this.falling.push({ toy, x: this.x, vx, left, isThrown: false });
    out.push({ type: "slip", toy });
  }

  private fallBody(dt: number, out: Happening[]) {
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    const moved = this.x + this.vx * dt,
      capped = Math.min(BODY.dive, moved);
    this.x = Math.max(BODY.left, capped);
    if (this.y > HIGH.pile) return;
    this.y = HIGH.pile;
    this.phase = "dip";
    this.pause = DIP;
    this.land(out);
  }

  private land(out: Happening[]) {
    const isFirst = this.dives === 0;
    this.dives += 1;
    const near = this.toys
      .filter((toy) => this.canCatch(toy))
      .map((toy) => ({ toy, off: Math.abs(this.xOf(toy) - this.x) }))
      .sort((a, b) => a.off - b.off);
    const sting = near.find(({ toy, off }) => toy.kind === "cactus" && off < STING);
    if (sting && !isFirst) {
      const lost = this.held;
      this.held = [];
      this.grip = 1;
      this.misses += 1;
      this.combo = 0;
      out.push({ type: "ouch", x: this.x, lost });
      return;
    }
    const isNear = near.some(({ toy, off }) => toy.kind !== "cactus" && off < reachOf(toy.kind)),
      isFull = this.held.some((toy) => toy.kind === "king"),
      room = isFull ? 0 : ROOM - this.held.length,
      // 첫 손짓은 멀리 떨어져도 하나는 붙는다
      isLucky = isFirst && !isNear,
      most = isLucky ? 1 : Math.min(3, room),
      caught = near
        .filter(
          ({ toy, off }) =>
            toy.kind !== "cactus" && off < (isLucky ? FIRST_REACH : reachOf(toy.kind)),
        )
        .slice(0, most)
        .map(({ toy }) => toy);
    if (caught.length === 0) {
      if (room > 0) {
        this.misses += 1;
        this.combo = 0;
      }
      out.push({ type: "miss", x: this.x });
      return;
    }
    // 먼저 모두 품은 뒤에 빈자리를 채운다: 품은 큰 것도 세어야 둘이 되지 않는다
    this.held.push(...caught);
    for (const toy of caught) {
      if (toy.kind === "king") this.toys = this.toys.filter((each) => each !== toy);
      else this.replace(toy);
      if (this.cat?.toy === toy) this.cat = null;
    }
    this.lastDive = this.x;
    this.grip = 1;
    out.push({ type: "splash", x: this.x, toys: caught });
  }

  private reelSpeed = 0;

  private waitInPile(dt: number) {
    this.pause -= dt;
    if (this.pause > 0) return;
    // 파묻힌 자리에서 줄이 다시 팽팽해진다: 수레와 어긋난 만큼 흔들리며 올라온다
    const dx = this.x - this.cart,
      dy = HIGH.rail - this.y;
    this.rope = Math.hypot(dx, dy);
    this.angle = Math.atan2(dx, dy);
    this.swing = 0;
    this.reelSpeed = (this.rope - HIGH.rope) / REEL;
    this.phase = "rise";
  }

  private dropToys(dt: number, out: Happening[]) {
    const landed: Falling[] = [];
    for (const each of this.falling) {
      each.left -= dt;
      each.x += each.vx * dt;
      if (each.left <= 0) landed.push(each);
    }
    if (landed.length === 0) return;
    this.falling = this.falling.filter((each) => each.left > 0);
    for (const { toy, x, isThrown } of landed) {
      const away = x - CHUTE.x,
        off = Math.abs(away),
        isShut = this.doorAt() < 0.5,
        isOver = off < this.mouthHalf;
      if (isOver && !isShut) {
        this.collect(toy, out);
        continue;
      }
      if (isThrown) {
        this.misses += 1;
        this.combo = 0;
        out.push({ type: "out", toy, x, isShut: isShut && isOver });
      }
    }
  }

  private collect(toy: Toy, out: Happening[]) {
    if (this.isClear) return;
    // 마지막 다섯 점은 큰 곰의 것이다
    const added = this.score + WORTH[toy.kind],
      most = toy.kind === "king" ? TARGET : TARGET - LAST;
    this.score = Math.min(most, added);
    if (!this.hasPut) {
      this.hasPut = true;
      const seat = this.freeSeat(),
        cactus = this.make("cactus", seat, 0.6);
      this.toys.push(cactus);
    }
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    out.push({ type: "in", toy, combo: this.combo });
    if (this.isClear) {
      out.push({ type: "clear" });
      return;
    }
    const reached = STAGES.filter((from) => this.score >= from).length - 1;
    if (reached <= this.stage) return;
    this.stage = reached;
    this.cat = null;
    this.golds = GOLDS[this.stage];
    this.bigs = this.golds > 0 ? 0 : 1;
    out.push({ type: "stage", stage: this.stage });
  }

  // 고양이: 가장 값진 것을 노리고 내려와 채 간다. 먼저 집으면 헛손질한다
  private prowl(dt: number, out: Happening[]) {
    if (this.cat) {
      this.cat.reach += dt / CAT.reach;
      const { toy, reach } = this.cat;
      if (!this.canCatch(toy)) this.cat = null;
      else if (reach >= 1) {
        this.cat = null;
        this.replace(toy);
        out.push({ type: "steal", toy });
      }
      if (!this.cat) this.catRest = CAT.rest;
      return;
    }
    this.catRest -= dt;
    if (this.catRest > 0) return;
    const wanted = this.toys
      .filter((toy) => this.canCatch(toy) && toy.kind !== "cactus")
      .filter((toy) => {
        const later = this.xOf(toy, CAT.reach);
        return later > FIELD.left && later < FIELD.right;
      })
      .sort((a, b) => WORTH[b.kind] - WORTH[a.kind])[0];
    if (!wanted) return;
    this.cat = { toy: wanted, reach: 0 };
    out.push({ type: "cat", toy: wanted });
  }
}

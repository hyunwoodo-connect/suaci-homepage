import { TRAINS } from "../goal";

// 저 내려요: 위에서 본 열차 한 칸. 동그란 승객들 사이를 몸으로 비집고 나가, 문이 닫히기 전에 내린다.
// 부딪히지 않고 빠져나갈수록 빨라지고(slip), 정면으로 밀면 느려진다. 자는 큰 사람에게 박으면 튕겨 나온다.
// x 는 좌우, z 는 앞뒤(문은 z 가 작은 쪽 벽, 가끔은 반대쪽 벽). 그림은 모른다

/** 칸의 크기(m, 가운데에서 벽까지) */
export const ROOM = { x: 1.75, z: 3.5 } as const;
/** 문이 열린 폭의 절반(m) */
export const DOOR_HALF = 0.52;
/** 나의 크기(m)와 빠르기(m/s) */
export const ME = 0.27;
/** 옆 벽에서 떨어지는 거리(m) — 큰 머리가 좌석을 넘지 않는다 */
export const ELBOW = 0.52;
const RUN = 1.5,
  GRIP = 10;
/** 막힘없이 갈 때 빨라지는 만큼(배) · 다 오르는 데 걸리는 시간(초) */
const DASH = 1.2,
  WARM = 0.9;
/** 정면으로 부딪힌 정도가 이만큼이면 박은 것이다 */
const HEAD_ON = 0.42;
/** 튕겨서 비틀거리는 시간(초) */
export const DAZE = 0.75;
/** 문이 닫히는 데 걸리는 시간 · 다시 열릴 때까지(초) */
export const CLOSING = 1.3;
const SHUT = 2;
/** 이만큼 밀고 있으면 비켜 준다(초) */
const YIELD = 1.6;
/** 문 자리 셋 */
const SPOTS = [-1.05, 0, 1.05] as const;

/** 승객의 종류: 보통 · 백팩을 멘 사람 · 서서 자는 큰 사람 */
export type RiderKind = "plain" | "pack" | "sleeper";
const BUILD: Record<RiderKind, { r: number; weight: number }> = {
  plain: { r: 0.25, weight: 1 },
  pack: { r: 0.33, weight: 1.9 },
  sleeper: { r: 0.36, weight: 9 },
};

/** 승객 하나 */
export interface Rider {
  kind: RiderKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  weight: number;
  homeX: number;
  homeZ: number;
  /** 방금 밀린 정도(0~1) */
  shoved: number;
  /** 자는 사람이 박힌 횟수 — 두 번이면 깨서 비켜 준다 */
  bonks: number;
  /** 먼저 내렸다 */
  isOut: boolean;
  /** 내린 뒤 흩어지는 쪽 */
  lane: number;
  /** 이 역에서 내리는 사람 */
  isLeaving: boolean;
}

/** 열차 하나: 승객 수, 흔들림의 세기, 문이 열려 있는 시간, 문이 도중에 반대쪽으로 바뀌나 */
interface TrainPlan {
  plain: number;
  pack: number;
  sleeper: number;
  sway: number;
  open: number;
  isSwapped: boolean;
  /** 절반이 함께 내린다 */
  isRush: boolean;
}
/** 첫 두 대는 늘 같다: 한산한 칸, 붐비는 칸 */
const OPENERS: readonly TrainPlan[] = [
  { plain: 8, pack: 0, sleeper: 0, sway: 0, open: 7, isSwapped: false, isRush: false },
  { plain: 13, pack: 3, sleeper: 2, sway: 0, open: 4.6, isSwapped: false, isRush: false },
];
/** 가운데 여섯 대: 판마다 순서가 섞인다 */
const MIDDLES: readonly TrainPlan[] = [
  { plain: 14, pack: 5, sleeper: 3, sway: 3.8, open: 4.6, isSwapped: false, isRush: false },
  { plain: 14, pack: 4, sleeper: 3, sway: 0, open: 4.4, isSwapped: true, isRush: false },
  { plain: 16, pack: 5, sleeper: 4, sway: 0, open: 4.2, isSwapped: false, isRush: false },
  { plain: 15, pack: 5, sleeper: 4, sway: 3.8, open: 4.4, isSwapped: true, isRush: false },
  { plain: 16, pack: 5, sleeper: 3, sway: 0, open: 4.8, isSwapped: false, isRush: true },
  { plain: 10, pack: 10, sleeper: 3, sway: 0, open: 4.4, isSwapped: false, isRush: false },
];
/** 마지막 한 대: 흔들리고, 절반이 쏟아지고, 문이 짧게 열린다 */
const LAST: TrainPlan = {
  plain: 17,
  pack: 6,
  sleeper: 4,
  sway: 4.4,
  open: 4.6,
  isSwapped: false,
  isRush: true,
};
/** 우르르 내리는 빠르기(m/s) · 시작하는 때(초) */
const RUSH = 1.15,
  RUSH_AT = 0.7;
/** 한 사람씩 내리는 간격(초) · 내린 사람의 걸음(m/s) */
const TURN = 0.36,
  STROLL = 1.7;

/** 문의 상태 */
export type Door = "open" | "closing" | "shut";
/** 게임에 알리는 일 */
export type Happening =
  | { type: "bump"; rider: number; force: number }
  /** 큰 사람에게 정면으로 박았다 */
  | { type: "bonk"; rider: number }
  /** 막힘없이 가서 가장 빨라졌다 */
  | { type: "dash" }
  | { type: "closing" }
  | { type: "miss" }
  | { type: "opened" }
  | { type: "swap" }
  | { type: "off"; train: number; isSmooth: boolean }
  | { type: "home" };

/** 한 판 */
export class Commute {
  train = 0;
  riders: Rider[] = [];
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  door: Door = "open";
  doorX = 0;
  /** 문이 있는 벽: -1 이면 앞(멀리), 1 이면 뒤(가까이) */
  side: -1 | 1 = -1;
  /** 문의 상태가 바뀔 때까지(초) */
  left = 0;
  /** 이번에 문이 열려 있는 전체 시간(초) */
  wait = 1;
  time = 0;
  /** 열차가 지금 미는 힘(m/s²) */
  sway = 0;
  /** 내가 눌린 정도(0~1) */
  squeeze = 0;
  /** 막힘없이 빠져나간 정도(0~1) — 빨라진다 */
  slip = 0;
  /** 박아서 비틀거리는 시간(초) */
  daze = 0;
  misses = 0;
  combo = 0;
  bestCombo = 0;
  isHome = false;
  private missedHere = false;
  private swapAt = Infinity;
  private touched = new Set<number>();
  private hasDashed = false;
  /** 밀고 있는데 못 나아간 시간(초) */
  private jammed = 0;
  private turn = 0;
  private lane = 1;

  private readonly plans: readonly TrainPlan[];

  constructor(private readonly rand: () => number) {
    const middles = [...MIDDLES];
    for (let i = middles.length - 1; i > 0; i -= 1) {
      const pick = this.rand() * (i + 1),
        j = Math.floor(pick);
      [middles[i], middles[j]] = [middles[j], middles[i]];
    }
    this.plans = [...OPENERS, ...middles, LAST];
    this.board();
  }

  get plan(): TrainPlan {
    const last = this.plans.length - 1,
      at = Math.min(this.train, last);
    return this.plans[at];
  }

  /** dt 초 흐른다. pull: 가려는 쪽(길이 0~1) */
  advance(dt: number, pullX: number, pullZ: number): Happening[] {
    const out: Happening[] = [];
    if (this.isHome) return out;
    this.time += dt;
    this.turnDoor(dt, out);
    const phase = this.time * 1.9,
      wave = Math.sin(phase);
    this.sway = this.plan.sway * wave;
    this.walk(dt, pullX, pullZ);
    this.crowd(dt);
    const before = this.touched;
    this.touched = new Set();
    const loosened = this.squeeze - dt * 4;
    this.squeeze = Math.max(0, loosened);
    for (let i = 0; i < 4; i += 1) this.separate();
    for (const i of this.touched)
      if (!before.has(i)) {
        this.meet(i, out);
      }
    if (this.slip >= 1 && !this.hasDashed) {
      this.hasDashed = true;
      out.push({ type: "dash" });
    }
    if (this.isThrough()) this.getOff(out);
    return out;
  }

  /** 사람들이 문으로 쏟아지는 중 */
  get isRushing(): boolean {
    return this.plan.isRush && this.time > RUSH_AT && this.door !== "shut";
  }

  /** 문 앞까지 남은 거리(m) */
  get toDoor(): number {
    const wall = this.side * ROOM.z;
    const dx = this.doorX - this.x,
      dz = wall - this.z;
    return Math.hypot(dx, dz);
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 열차에 탄다: 문에서 먼 쪽에 서고, 승객을 겹치지 않게 세운다
  private board() {
    const { plan } = this;
    this.side = -1;
    this.doorX = this.pickDoor(this.doorX);
    this.door = "open";
    this.left = plan.open;
    this.wait = plan.open;
    this.swapAt = plan.isSwapped ? 1.5 : Infinity;
    this.missedHere = false;
    this.time = 0;
    this.x = -this.doorX * 0.7;
    this.z = ROOM.z - 0.6;
    this.vx = 0;
    this.vz = 0;
    this.squeeze = 0;
    this.slip = 0;
    this.daze = 0;
    this.hasDashed = false;
    this.jammed = 0;
    this.riders = [];
    this.touched.clear();
    const kinds: RiderKind[] = [];
    for (const kind of ["sleeper", "pack", "plain"] as const)
      for (let i = 0; i < plan[kind]; i += 1) kinds.push(kind);
    for (const [i, kind] of kinds.entries()) {
      const blockAt = kind === "sleeper" ? i : -1;
      this.seat(kind, blockAt);
    }
  }

  // 큰 사람은 문으로 가는 곧은 길에 세운다 — 앞만 보고 밀면 막힌다
  private seat(kind: RiderKind, blockAt: number) {
    const { r, weight } = BUILD[kind];
    let x = 0,
      z = 0;
    for (let tries = 0; tries < 60; tries += 1) {
      const across = this.rand() * 2 - 1;
      x = across * (ROOM.x - r);
      z = -ROOM.z + r + 0.15 + this.rand() * (ROOM.z * 2 - 1.75);
      if (blockAt >= 0) {
        const along = 0.2 + blockAt * 0.205;
        z = ROOM.z - 0.6 - along * (ROOM.z * 2 - 0.6);
        x = this.x + (this.doorX - this.x) * along + across * 0.35;
      }
      // 첫 열차는 문 앞을 비워 문이 바로 보이게 한다
      const besideDoor = x - this.doorX,
        beforeDoor = z + ROOM.z,
        isAtDoor = Math.hypot(besideDoor, beforeDoor) < 1.5;
      if (this.train === 0 && isAtDoor) continue;
      const isFree = this.riders.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
      const meX = this.x - x,
        meZ = this.z - z;
      if (isFree && Math.hypot(meX, meZ) > ME + r + 0.05) break;
    }
    // 문 앞에 선 사람은 모두 내린다 — 남아서 길을 막지 않는다
    const besideDoor = x - this.doorX,
      beforeDoor = z + ROOM.z,
      isByDoor = Math.hypot(besideDoor, beforeDoor) < 1.4;
    this.riders.push({
      kind,
      x,
      z,
      vx: 0,
      vz: 0,
      r,
      weight,
      homeX: x,
      homeZ: z,
      shoved: 0,
      bonks: 0,
      isOut: false,
      lane: 1,
      isLeaving: kind !== "sleeper" && (isByDoor || this.riders.length % 2 === 0),
    });
  }

  private pickDoor(before: number): number {
    const others = SPOTS.filter((spot) => spot !== before),
      drawn = this.rand() * others.length,
      at = Math.floor(drawn);
    const last = others.length - 1;
    return others[Math.min(at, last)];
  }

  private turnDoor(dt: number, out: Happening[]) {
    if (this.time >= this.swapAt) {
      this.swapAt = Infinity;
      this.side = 1;
      // 반대쪽 문은 지금 선 자리에서 먼 쪽에 열린다
      const isLeft = this.x < 0;
      this.doorX = isLeft ? SPOTS[2] : SPOTS[0];
      this.door = "open";
      this.left = this.plan.open;
      this.wait = this.left;
      out.push({ type: "swap" });
      return;
    }
    this.left -= dt;
    if (this.left > 0) return;
    if (this.door === "open") {
      this.door = "closing";
      this.left = CLOSING;
      out.push({ type: "closing" });
    } else if (this.door === "closing") {
      this.door = "shut";
      this.left = SHUT;
      this.misses += 1;
      this.combo = 0;
      this.missedHere = true;
      out.push({ type: "miss" });
    } else {
      this.door = "open";
      const again = this.plan.open * 0.6;
      this.left = Math.max(3.8, again);
      this.wait = this.left;
      out.push({ type: "opened" });
    }
  }

  private walk(dt: number, pullX: number, pullZ: number) {
    const dazeLeft = this.daze - dt;
    this.daze = Math.max(0, dazeLeft);
    const fade = -(this.daze > 0 ? 3 : GRIP) * dt,
      rate = 1 - Math.exp(fade),
      isStunned = this.daze > 0,
      pull = isStunned ? 0 : Math.hypot(pullX, pullZ),
      // 눌리면 느려지고, 막힘없이 가면 빨라진다
      pace = RUN * (1 + this.slip * DASH) * (1 - this.squeeze * (this.isRushing ? 0.45 : 0.88));
    const isFree = pull > 0.6 && this.squeeze < 0.12;
    if (isFree) this.slip += dt / WARM;
    else this.slip -= dt / (WARM * 1.5);
    const slid = Math.max(0, this.slip);
    this.slip = Math.min(1, slid);
    if (this.slip < 0.5) this.hasDashed = false;
    const goX = isStunned ? 0 : pullX * pace,
      goZ = isStunned ? 0 : pullZ * pace;
    this.vx += (goX - this.vx) * rate + this.sway * dt * 0.8;
    this.vz += (goZ - this.vz) * rate;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.drawIn(dt, pullZ);
    const isPushing = pull > 0.5 && this.squeeze > 0.05;
    const eased = this.jammed - dt * 4;
    this.jammed = isPushing ? this.jammed + dt : Math.max(0, eased);
  }

  // 문턱까지 왔고 문 쪽으로 끌면, 열린 틈으로 미끄러져 들어간다
  private drawIn(dt: number, pullZ: number) {
    const aside = this.doorX - this.x,
      isAtWall = this.z * this.side > ROOM.z - 0.7,
      isHeading = pullZ * this.side > 0.2;
    if (this.door === "shut" || !isAtWall || !isHeading || Math.abs(aside) > 0.85) return;
    const left = Math.abs(aside),
      most = 1.6 * dt;
    this.x += Math.sign(aside) * Math.min(left, most);
  }

  // 막 닿은 사람: 스치면 괜찮고, 정면이면 느려진다. 자는 큰 사람에게 박으면 튕긴다
  private meet(i: number, out: Happening[]) {
    const rider = this.riders[i],
      dx = rider.x - this.x,
      dz = rider.z - this.z,
      far = Math.hypot(dx, dz),
      gap = Math.max(0.001, far),
      headOn = (this.vx * dx + this.vz * dz) / gap / RUN,
      force = Math.max(0, headOn);
    out.push({ type: "bump", rider: i, force });
    const slipLeft = this.slip - force * 1.1;
    this.slip = Math.max(0, slipLeft);
    const isAsleep = rider.kind === "sleeper" && rider.bonks < 2;
    if (!isAsleep || force < HEAD_ON || this.daze > 0) return;
    rider.bonks += 1;
    if (rider.bonks === 2) rider.weight = 1.4;
    this.daze = DAZE;
    this.slip = 0;
    this.vx = (-dx / gap) * 2.6;
    this.vz = (-dz / gap) * 2.6;
    out.push({ type: "bonk", rider: i });
  }

  private crowd(dt: number) {
    const fade = -5 * dt,
      calm = Math.exp(fade);
    const { isRushing } = this;
    if (isRushing) this.letOut(dt);
    for (const rider of this.riders) {
      if (rider.isOut) {
        this.stroll(rider, dt);
        continue;
      }
      if (isRushing && rider.isLeaving) this.flow(rider, dt);
      // 밀려난 사람은 천천히 제자리로 돌아온다
      const back = rider.kind === "sleeper" ? 7 : 3;
      rider.vx += ((rider.homeX - rider.x) * back + this.sway * 1.3) * dt;
      rider.vz += (rider.homeZ - rider.z) * back * dt;
      rider.vx *= calm;
      rider.vz *= calm;
      rider.x += rider.vx * dt;
      rider.z += rider.vz * dt;
      const settled = rider.shoved - dt * 2.2;
      rider.shoved = Math.max(0, settled);
    }
  }

  // 우르르: 서 있을 자리가 문 쪽으로 흘러간다
  private flow(rider: Rider, dt: number) {
    const dx = this.doorX - rider.homeX,
      dz = this.side * ROOM.z - rider.homeZ,
      far = Math.hypot(dx, dz),
      gap = Math.max(0.001, far),
      most = RUSH * dt,
      step = Math.min(gap, most);
    rider.homeX += (dx / gap) * step;
    rider.homeZ += (dz / gap) * step;
  }

  // 문 앞에서 가장 가까운 한 사람씩 차례로 내린다 — 한꺼번에 몰려 서로를 뚫지 않게
  private letOut(dt: number) {
    this.turn -= dt;
    if (this.turn > 0 || this.door !== "open") return;
    const wall = this.side * ROOM.z;
    let first: Rider | null = null,
      least = 0.95;
    for (const rider of this.riders) {
      const dx = rider.x - this.doorX,
        dz = rider.z - wall,
        away = Math.hypot(dx, dz);
      if (!rider.isLeaving || rider.isOut || away >= least) continue;
      least = away;
      first = rider;
    }
    if (!first) return;
    first.isOut = true;
    this.turn = TURN;
    this.lane = -this.lane;
    first.lane = this.lane;
  }

  // 내린 사람: 문 한가운데로 나가서, 기둥 앞을 지나 좌우로 흩어진다
  private stroll(rider: Rider, dt: number) {
    const far = rider.z * this.side - ROOM.z,
      step = STROLL * dt;
    if (far < 0.95) {
      const aside = this.doorX - rider.x;
      const left = Math.abs(aside);
      rider.x += Math.sign(aside) * Math.min(left, step);
      if (far > -0.3 || left < 0.3) rider.z += this.side * step;
    } else rider.x += rider.lane * step;
  }

  // 겹친 몸을 서로 밀어낸다: 가벼운 쪽이 더 밀린다
  private separate() {
    const { riders } = this;
    for (const [i, a] of riders.entries()) {
      for (let j = i + 1; j < riders.length; j += 1) {
        const b = riders[j];
        // 내린 사람은 내린 사람끼리만 민다
        if (a.isOut !== b.isOut) continue;
        const dx = b.x - a.x,
          dz = b.z - a.z,
          far = Math.hypot(dx, dz),
          gap = Math.max(0.001, far),
          over = a.r + b.r - gap;
        if (over <= 0) continue;
        const share = b.weight / (a.weight + b.weight),
          nx = dx / gap,
          nz = dz / gap;
        a.x -= nx * over * share;
        a.z -= nz * over * share;
        b.x += nx * over * (1 - share);
        b.z += nz * over * (1 - share);
      }
      if (a.isOut) continue;
      this.press(i, a);
      this.keepIn(a);
    }
    this.fence();
  }

  // 나와 부딪힌 사람: 밀어내고, 나는 그만큼 눌린다
  private press(i: number, rider: Rider) {
    const dx = rider.x - this.x,
      dz = rider.z - this.z,
      far = Math.hypot(dx, dz),
      gap = Math.max(0.001, far),
      over = ME + rider.r - gap;
    if (over <= 0) return;
    this.touched.add(i);
    // 오래 밀면 꽉 낀 사람들이 비켜 준다 — 갇히는 자리가 없게
    const isYielding = this.jammed > YIELD && rider.kind !== "sleeper",
      weight = isYielding ? 0.1 : rider.weight,
      mine = 1.15,
      share = weight / (mine + weight),
      nx = dx / gap,
      nz = dz / gap;
    this.x -= nx * over * share;
    this.z -= nz * over * share;
    rider.x += nx * over * (1 - share);
    rider.z += nz * over * (1 - share);
    rider.vx += nx * over * 6 * (1 - share);
    rider.vz += nz * over * 6 * (1 - share);
    const shoved = rider.shoved + over * 6;
    rider.shoved = Math.min(1, shoved);
    const squeezed = this.squeeze + over * 1.1;
    this.squeeze = Math.min(1, squeezed);
  }

  private keepIn(rider: Rider) {
    const wide = ROOM.x - rider.r,
      long = ROOM.z - rider.r;
    const fromLeft = Math.max(-wide, rider.x);
    rider.x = Math.min(wide, fromLeft);
    const fromBack = Math.max(-long, rider.z);
    rider.z = Math.min(long, fromBack);
  }

  // 벽. 문이 열려 있고 그 앞이면 벽이 없다
  private fence() {
    const wide = ROOM.x - ELBOW,
      long = ROOM.z - ME,
      aside = this.x - this.doorX,
      isAtDoor = this.door !== "shut" && Math.abs(aside) < DOOR_HALF - ME * 0.55;
    const fromLeft = Math.max(-wide, this.x);
    this.x = Math.min(wide, fromLeft);
    const farEnd = isAtDoor && this.side === -1 ? -ROOM.z - 1 : -long,
      // 가까운 벽은 몸을 가리므로 발과 손이 벽을 뚫지 않게 더 떨어진다
      nearEnd = isAtDoor && this.side === 1 ? ROOM.z + 1 : ROOM.z - ELBOW;
    const fromBack = Math.max(farEnd, this.z);
    this.z = Math.min(nearEnd, fromBack);
  }

  private isThrough(): boolean {
    return this.z * this.side > ROOM.z;
  }

  private getOff(out: Happening[]) {
    const isSmooth = !this.missedHere;
    this.combo = isSmooth ? this.combo + 1 : 0;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.train += 1;
    out.push({ type: "off", train: this.train, isSmooth });
    if (this.train < TRAINS) return;
    this.isHome = true;
    out.push({ type: "home" });
  }

  /** 다음 열차로 갈아탄다(내리는 연출이 끝난 뒤에 부른다) */
  next() {
    if (!this.isHome) this.board();
  }
}

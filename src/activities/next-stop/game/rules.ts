import { TRAINS } from "../goal";

// 저 내려요: 위에서 본 열차 한 칸. 동그란 승객들 사이를 몸으로 밀고 나가, 열린 문으로 내린다.
// x 는 좌우, z 는 앞뒤(문은 z 가 작은 쪽 벽, 가끔은 반대쪽 벽). 그림은 모른다

/** 칸의 크기(m, 가운데에서 벽까지) · 문이 열린 폭의 절반 */
export const ROOM = { x: 1.75, z: 4 } as const;
export const DOOR_HALF = 0.52;
/** 나의 크기(m)와 빠르기(m/s) */
export const ME = 0.27;
const RUN = 2.5,
  GRIP = 9;
/** 문이 닫히는 데 걸리는 시간 · 다시 열릴 때까지(초) */
export const CLOSING = 1.3;
const SHUT = 1.4;
/** 문 자리 셋 */
const SPOTS = [-1.05, 0, 1.05] as const;

/** 승객의 종류: 보통 · 백팩을 멘 사람 · 서서 자는 큰 사람 */
export type RiderKind = "plain" | "pack" | "sleeper";
const BUILD: Record<RiderKind, { r: number; weight: number }> = {
  plain: { r: 0.25, weight: 1 },
  pack: { r: 0.33, weight: 1.9 },
  sleeper: { r: 0.42, weight: 9 },
};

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
}

/** 열차 하나: 승객 수, 흔들림의 세기, 문이 열려 있는 시간, 문이 도중에 반대쪽으로 바뀌나 */
interface TrainPlan {
  plain: number;
  pack: number;
  sleeper: number;
  sway: number;
  open: number;
  isSwapped: boolean;
}
const PLANS: readonly TrainPlan[] = [
  { plain: 8, pack: 0, sleeper: 0, sway: 0, open: 14, isSwapped: false },
  { plain: 14, pack: 4, sleeper: 2, sway: 0, open: 12, isSwapped: false },
  { plain: 16, pack: 5, sleeper: 3, sway: 3.4, open: 12, isSwapped: false },
  { plain: 16, pack: 5, sleeper: 3, sway: 0, open: 11, isSwapped: true },
  { plain: 18, pack: 6, sleeper: 4, sway: 0, open: 12, isSwapped: false },
  { plain: 18, pack: 7, sleeper: 4, sway: 3.4, open: 11, isSwapped: true },
  { plain: 20, pack: 7, sleeper: 4, sway: 3.8, open: 11, isSwapped: false },
];

export type Door = "open" | "closing" | "shut";
export type Happening =
  | { type: "bump"; rider: number; force: number }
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
  time = 0;
  /** 열차가 지금 미는 힘(m/s²) */
  sway = 0;
  /** 내가 눌린 정도(0~1) */
  squeeze = 0;
  misses = 0;
  combo = 0;
  bestCombo = 0;
  isHome = false;
  private missedHere = false;
  private swapAt = Infinity;
  private touched = new Set<number>();

  constructor(private readonly rand: () => number) {
    this.board();
  }

  get plan(): TrainPlan {
    return PLANS[Math.min(this.train, PLANS.length - 1)];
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
    this.squeeze = Math.max(0, this.squeeze - dt * 4);
    for (let i = 0; i < 4; i += 1) this.separate();
    for (const i of this.touched)
      if (!before.has(i)) {
        const force = Math.hypot(this.vx, this.vz) / RUN;
        out.push({ type: "bump", rider: i, force });
      }
    if (this.isThrough()) this.getOff(out);
    return out;
  }

  /** 문 앞까지 남은 거리(m) */
  get toDoor(): number {
    const wall = this.side * ROOM.z;
    return Math.hypot(this.doorX - this.x, wall - this.z);
  }

  /* ─── 내부 ─────────────────────────── */

  // 새 열차에 탄다: 문에서 먼 쪽에 서고, 승객을 겹치지 않게 세운다
  private board() {
    const { plan } = this;
    this.side = -1;
    this.doorX = this.pickDoor(this.doorX);
    this.door = "open";
    this.left = plan.open;
    this.swapAt = plan.isSwapped ? 2.4 : Infinity;
    this.missedHere = false;
    this.time = 0;
    this.x = -this.doorX * 0.7;
    this.z = ROOM.z - 0.6;
    this.vx = 0;
    this.vz = 0;
    this.squeeze = 0;
    this.riders = [];
    this.touched.clear();
    const kinds: RiderKind[] = [];
    for (const kind of ["sleeper", "pack", "plain"] as const)
      for (let i = 0; i < plan[kind]; i += 1) kinds.push(kind);
    for (const [i, kind] of kinds.entries()) this.seat(kind, kind === "sleeper" ? i : -1);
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
        const along = 0.24 + blockAt * 0.18;
        z = ROOM.z - 0.6 - along * (ROOM.z * 2 - 0.6);
        x = this.x + (this.doorX - this.x) * along + across * 0.35;
      }
      const isFree = this.riders.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r + r) * 0.92);
      if (isFree && Math.hypot(this.x - x, this.z - z) > ME + r + 0.05) break;
    }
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
    });
  }

  private pickDoor(before: number): number {
    const others = SPOTS.filter((spot) => spot !== before),
      at = Math.floor(this.rand() * others.length);
    return others[Math.min(at, others.length - 1)];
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
      this.left = this.plan.open * 0.6;
      out.push({ type: "opened" });
    }
  }

  private walk(dt: number, pullX: number, pullZ: number) {
    const fade = -GRIP * dt,
      rate = 1 - Math.exp(fade),
      // 눌리면 느려진다
      pace = RUN * (1 - this.squeeze * 0.6);
    this.vx += (pullX * pace - this.vx) * rate + this.sway * dt * 0.8;
    this.vz += (pullZ * pace - this.vz) * rate;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
  }

  private crowd(dt: number) {
    const fade = -5 * dt,
      calm = Math.exp(fade);
    for (const rider of this.riders) {
      // 밀려난 사람은 천천히 제자리로 돌아온다
      const back = rider.kind === "sleeper" ? 1.2 : 3;
      rider.vx += ((rider.homeX - rider.x) * back + this.sway * 1.3) * dt;
      rider.vz += (rider.homeZ - rider.z) * back * dt;
      rider.vx *= calm;
      rider.vz *= calm;
      rider.x += rider.vx * dt;
      rider.z += rider.vz * dt;
      rider.shoved = Math.max(0, rider.shoved - dt * 2.2);
    }
  }

  // 겹친 몸을 서로 밀어낸다: 가벼운 쪽이 더 밀린다
  private separate() {
    const { riders } = this;
    for (const [i, a] of riders.entries()) {
      for (let j = i + 1; j < riders.length; j += 1) {
        const b = riders[j],
          dx = b.x - a.x,
          dz = b.z - a.z,
          gap = Math.max(0.001, Math.hypot(dx, dz)),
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
      this.press(i, a);
      this.keepIn(a);
    }
    this.fence();
  }

  // 나와 부딪힌 사람: 밀어내고, 나는 그만큼 눌린다
  private press(i: number, rider: Rider) {
    const dx = rider.x - this.x,
      dz = rider.z - this.z,
      gap = Math.max(0.001, Math.hypot(dx, dz)),
      over = ME + rider.r - gap;
    if (over <= 0) return;
    this.touched.add(i);
    const mine = 1.15,
      share = rider.weight / (mine + rider.weight),
      nx = dx / gap,
      nz = dz / gap;
    this.x -= nx * over * share;
    this.z -= nz * over * share;
    rider.x += nx * over * (1 - share);
    rider.z += nz * over * (1 - share);
    rider.vx += nx * over * 6 * (1 - share);
    rider.vz += nz * over * 6 * (1 - share);
    rider.shoved = Math.min(1, rider.shoved + over * 6);
    this.squeeze = Math.min(1, this.squeeze + over * 1.1);
  }

  private keepIn(rider: Rider) {
    const wide = ROOM.x - rider.r,
      long = ROOM.z - rider.r;
    rider.x = Math.min(wide, Math.max(-wide, rider.x));
    rider.z = Math.min(long, Math.max(-long, rider.z));
  }

  // 벽. 문이 열려 있고 그 앞이면 벽이 없다
  private fence() {
    const wide = ROOM.x - ME,
      long = ROOM.z - ME,
      isAtDoor = this.door !== "shut" && Math.abs(this.x - this.doorX) < DOOR_HALF - ME * 0.55;
    this.x = Math.min(wide, Math.max(-wide, this.x));
    const farEnd = isAtDoor && this.side === -1 ? -ROOM.z - 1 : -long,
      nearEnd = isAtDoor && this.side === 1 ? ROOM.z + 1 : long;
    this.z = Math.min(nearEnd, Math.max(farEnd, this.z));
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

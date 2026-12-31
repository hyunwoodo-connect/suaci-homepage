import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import type { Lane, Spot } from "./course";
import { placeOn, spotOn } from "./course";
import type { Rect } from "./racks";
import { blockerAt } from "./rules";
import { FACING, place, YAWS } from "./world";

// 문 닫을 채비를 하는 직원: 통로 한쪽을 오가는 펭귄과, 펭귄이 모는 청소차. 부딪히면 매대를 훌쩍 넘어 피한다

const COUNT = 4;
/** 피할 때 옆으로 넘어가는 거리 · 높이(m) · 걸리는 시간(초): 매대에 쌓인 물건 위로 지나간다 */
const OVER = 2.2,
  HIGH = 2.1,
  FLIGHT = 0.8;

interface Worker {
  root: THREE.Group;
  penguin: THREE.Mesh;
  cleaner: THREE.Mesh;
  /** 사라질 때의 펑 구름 */
  puff: THREE.Mesh;
  lane: Lane | null;
  /** 피한 뒤 지난 시간. 오가는 중이면 -1 */
  fled: number;
  from: THREE.Vector3;
  /** 넘어가서 내려설 바닥이 있다 */
  isRoomy: boolean;
}

/** 직원들 */
export class Crew {
  readonly root = new THREE.Group();
  private readonly workers: Worker[] = [];
  private readonly spot = new THREE.Vector3();
  private lanes: readonly Lane[] = [];
  private walls: readonly Rect[] = [];

  constructor(toy: THREE.Material) {
    for (let i = 0; i < COUNT; i += 1) {
      const root = new THREE.Group(),
        penguin = buildPenguin(toy),
        cleaner = buildCleaner(toy),
        puff = buildPuff(toy),
        from = new THREE.Vector3();
      puff.visible = false;
      this.root.add(puff);
      root.add(penguin, cleaner);
      root.visible = false;
      this.root.add(root);
      this.workers.push({
        root,
        penguin,
        cleaner,
        puff,
        lane: null,
        fled: -1,
        from,
        isRoomy: true,
      });
    }
  }

  /** 통로들에 있는 직원을 세운다. walls: 진열대가 차지하는 바닥 */
  build(lanes: readonly Lane[], walls: readonly Rect[]) {
    this.lanes = lanes;
    this.walls = walls;
    const busy = lanes.filter((lane) => lane.blocker),
      wanted = new Set<Lane | null>(busy);
    for (const worker of this.workers) if (!wanted.has(worker.lane)) this.rest(worker);
    for (const lane of busy) {
      if (this.workers.some((one) => one.lane === lane)) continue;
      const free = this.workers.find((one) => one.lane === null);
      if (!free) return;
      free.lane = lane;
      free.fled = -1;
      free.root.visible = true;
      free.root.scale.setScalar(1);
      const isCleaner = lane.blocker?.kind === "cleaner";
      free.cleaner.visible = isCleaner;
      const seat = isCleaner ? 0.4 : 0,
        rear = isCleaner ? -0.06 : 0;
      free.penguin.position.set(0, seat, rear);
      const size = isCleaner ? 0.8 : 1.15;
      free.penguin.scale.setScalar(size);
    }
  }

  /** clock: 판의 시계(오가는 자리), time: 그림의 시계 */
  update(dt: number, clock: number, time: number) {
    for (const worker of this.workers) {
      const { lane, root, penguin } = worker,
        blocker = lane?.blocker;
      if (!lane || !blocker) continue;
      if (blocker.isGone) {
        this.flee(worker, lane, dt);
        continue;
      }
      const along = blockerAt(blocker, clock),
        later = clock + 0.05,
        soon = blockerAt(blocker, later),
        [u, v] = spotOn(lane, along, blocker.off),
        isBack = soon < along,
        ahead = YAWS[lane.dir],
        yaw = isBack ? ahead + Math.PI : ahead,
        beat = time * 11,
        waddle = Math.sin(beat) * 0.12,
        apart = yaw - root.rotation.y,
        sine = Math.sin(apart),
        cosine = Math.cos(apart),
        gap = Math.atan2(sine, cosine),
        quick = dt * 7,
        turned = gap * Math.min(1, quick);
      root.position.set(u, 0, -v);
      root.rotation.y += turned;
      penguin.rotation.z = blocker.kind === "penguin" ? waddle : waddle * 0.4;
      worker.from.copy(root.position);
    }
  }

  /** 새 판 */
  clear() {
    for (const worker of this.workers) this.rest(worker);
  }

  /* ─── 내부 ─────────────────────────── */

  private rest(worker: Worker) {
    worker.lane = null;
    worker.fled = -1;
    worker.root.visible = false;
    worker.puff.visible = false;
    worker.root.position.y = 0;
  }

  // 매대를 훌쩍 넘어 바깥 바닥에 내려선다. 청소차도 탄 채로 넘는다. 넘어갈 바닥이 없으면 매대 위 하늘에서 사라진다
  private flee(worker: Worker, lane: Lane, dt: number) {
    const { blocker } = lane,
      { root, from } = worker;
    if (!blocker) return;
    const side = Math.sign(blocker.off),
      off = side * (Math.abs(blocker.off) + OVER),
      spot = spotOn(lane, blocker.along, off);
    if (worker.fled < 0) {
      worker.fled = 0;
      worker.isRoomy = this.isClear(spot, lane);
    }
    worker.fled += dt;
    const flown = worker.fled / FLIGHT,
      share = Math.min(1, flown),
      phase = share * Math.PI,
      gone = worker.isRoomy ? (worker.fled - FLIGHT - 0.5) / 0.2 : (share - 0.5) / 0.22,
      some = Math.max(0, gone),
      left = 1 - Math.min(1, some),
      size = Math.max(0.001, left);
    place(spot, 0, this.spot);
    root.position.lerpVectors(from, this.spot, share);
    root.position.y = Math.sin(phase) * HIGH;
    root.rotation.y = FACING + share * Math.PI * 2;
    root.scale.setScalar(size);
    root.visible = left > 0;
    worker.penguin.rotation.z = 0;
    // 줄어들기 시작하는 자리에서 펑
    const { puff } = worker,
      wait = worker.isRoomy ? FLIGHT + 0.5 : FLIGHT * 0.5,
      swelled = (worker.fled - wait) / 0.5,
      isPuffing = swelled > 0 && swelled < 1,
      swell = Math.max(0, swelled) * Math.PI,
      wave = Math.sin(swell),
      round = Math.max(0.001, wave) * 1.15;
    puff.visible = isPuffing;
    if (!isPuffing) return;
    puff.position.copy(root.position);
    puff.position.y += 0.35 + swelled * 0.25;
    puff.scale.setScalar(round);
    puff.rotation.y = swelled * 1.2;
  }

  // 내려설 자리에 매대도 길도 없나
  private isClear(spot: Spot, own: Lane): boolean {
    const [u, v] = spot,
      room = 0.4;
    for (const [left, right, low, high] of this.walls)
      if (u > left - room && u < right + room && v > low - room && v < high + room) return false;
    return this.lanes.every((lane) => {
      if (lane === own) return true;
      const { along, off } = placeOn(lane, spot),
        isPast = along < -lane.back - room || along > lane.length + lane.half + room;
      return isPast || Math.abs(off) > lane.half + room;
    });
  }
}

/** 펭귄 직원(+z 를 본다, 키 0.6m 쯤) */
export function buildPenguin(toy: THREE.Material): THREE.Mesh {
  const ink = "#3b4a6b",
    beak = new THREE.ConeGeometry(0.042, 0.1, 10),
    solid = new Solid()
      .ball(0.19, ink, { at: [0, 0.23, 0], size: [1, 1.15, 0.92] })
      .ball(0.16, "#ffffff", { at: [0, 0.21, 0.055], size: [0.95, 1.12, 0.85] })
      .ball(0.155, ink, { at: [0, 0.48, 0.01] })
      .box([0.24, 0.17, 0.05], "#caf15e", { at: [0, 0.2, 0.18], turn: [-0.08, 0, 0] }, 0.022)
      .add(beak, "#ffa53c", {
        at: [0, 0.455, 0.19],
        turn: [Math.PI / 2, 0, 0],
      });
  for (const x of [-1, 1]) {
    const cheek = x * 0.062,
      eye = x * 0.066,
      wing = x * 0.2,
      foot = x * 0.08,
      droop = x * 0.35;
    solid
      .ball(0.075, "#ffffff", { at: [cheek, 0.485, 0.1], size: [1, 1.15, 0.8] })
      .ball(0.02, "#2f2a35", { at: [eye, 0.5, 0.157] })
      .ball(0.075, ink, { at: [wing, 0.27, 0], size: [0.42, 1.5, 0.9], turn: [0, 0, droop] })
      .ball(0.06, "#ffa53c", { at: [foot, 0.028, 0.06], size: [1, 0.45, 1.4] });
  }
  return solid.mesh(toy);
}

/* ─── 내부 ─────────────────────────── */

function buildPuff(toy: THREE.Material): THREE.Mesh {
  const solid = new Solid().ball(0.3, "#ffffff", { at: [0, 0, 0] });
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2,
      x = Math.cos(angle) * 0.3,
      z = Math.sin(angle) * 0.3,
      y = (i % 2) * 0.2 - 0.08,
      size = 0.17 + (i % 3) * 0.025;
    solid.ball(size, "#f4f1ff", { at: [x, y, z] });
  }
  return solid.mesh(toy);
}

function buildCleaner(toy: THREE.Material): THREE.Mesh {
  const lying = Math.PI / 2,
    solid = new Solid()
      .box([0.5, 0.24, 0.62], "#ffd23f", { at: [0, 0.24, 0] }, 0.09)
      .box([0.42, 0.06, 0.42], "#fff6ea", { at: [0, 0.37, -0.06] }, 0.03)
      .box([0.4, 0.2, 0.08], "#ffb31f", { at: [0, 0.42, 0.25], turn: [-0.2, 0, 0] }, 0.035)
      .tube(0.17, 0.2, 0.09, "#6fd3f2", { at: [0, 0.06, 0.2] });
  for (const x of [-1, 1]) {
    const lamp = x * 0.15,
      wheel = x * 0.22;
    solid
      .ball(0.05, "#ffffff", { at: [lamp, 0.27, 0.31], size: [1, 1, 0.5] })
      .tube(0.085, 0.085, 0.07, "#4a4458", { at: [wheel, 0.085, -0.18], turn: [0, 0, lying] });
  }
  return solid.mesh(toy);
}

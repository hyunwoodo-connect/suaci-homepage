import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Day, Spot } from "./course";
import { centreOf, halfOf } from "./course";
import type { Kit } from "./kit";
import { BLOCK_HEIGHT } from "./kit";

// 날짜 칸 하나의 모습: 두꺼운 종이 뭉치 위에 날짜 한 장. 누르면 눌리고, 닿으면 출렁이고, 떠나면 날짜가 뜯겨 나간다

/** 힘을 다 모으면 눌리는 깊이(m) */
const PRESS_DEPTH = 0.36;
/** 출렁임: 되돌리는 힘과 잦아드는 빠르기 */
const STIFFNESS = 260,
  DAMPING = 13;
/** 이만큼 가라앉으면 떨기 시작하고, 다 가라앉을 즈음엔 이만큼(m) 떤다 — 곧 잠긴다는 둘째 신호 */
const SHIVER_FROM = 0.4,
  SHIVER_REACH = 0.035;
/** 동그라미를 다 치기까지(초) */
const RING_SECONDS = 0.22;

/** 날짜 칸의 모습 */
export class BlockView {
  readonly root = new THREE.Group();
  private readonly stack: THREE.Mesh;
  private readonly page: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly note: THREE.Mesh | null = null;
  private readonly spot: Spot = { x: 0, z: 0 };
  private dip = 0;
  private speed = 0;
  private ringTime = -1;
  isTorn = false;

  constructor(
    private readonly kit: Kit,
    readonly day: Day,
    private readonly print: THREE.Texture,
  ) {
    const isNight = day.kind === "overtime";
    const shape = kit.stacks[(day.week + day.weekday) % kit.stacks.length];
    const edge = isNight ? kit.nightEdge : kit.edge;
    this.stack = new THREE.Mesh(shape, edge);
    this.stack.castShadow = true;
    this.stack.receiveShadow = true;
    const paper = new THREE.MeshLambertMaterial({ map: print });
    this.page = new THREE.Mesh(kit.page, paper);
    this.page.position.y = 0.008;
    this.page.receiveShadow = true;
    this.root.add(this.stack, this.page);
    const noteKind = day.kind;
    if (noteKind === "meeting" || noteKind === "overtime" || noteKind === "holiday") {
      this.note = new THREE.Mesh(kit.note, kit.notes[noteKind]);
      this.note.scale.setScalar(0.62);
      this.note.rotation.z = -0.09;
      this.note.castShadow = true;
      this.root.add(this.note);
    }
    const ring = kit.ring.clone();
    this.ring = new THREE.Mesh(ring, kit.pen);
    this.ring.visible = false;
    this.root.add(this.ring);
  }

  /** 윗면의 높이(m) */
  get top(): number {
    return this.root.position.y;
  }

  /** 날짜 장의 그림(뜯겨 날아가는 종이가 쓴다) */
  get picture(): THREE.Texture {
    return this.print;
  }

  /** 내려앉는 힘으로 출렁인다(m/초, 아래가 음수) */
  kick(speed: number) {
    this.speed += speed;
  }

  /** 숫자에 빨간 동그라미를 친다 */
  circle() {
    this.ringTime = 0;
  }

  /** 날짜를 뜯는다 */
  tear() {
    this.isTorn = true;
    this.page.material.map = this.kit.torn;
    this.ringTime = -1;
  }

  /** 뜯기 전으로 */
  restore() {
    this.isTorn = false;
    this.page.material.map = this.print;
    this.ringTime = -1;
  }

  /** 한 프레임. load: 모은 힘(0..1) · sunk: 가라앉은 정도(0..1) */
  update(time: number, dt: number, load: number, sunk: number) {
    const { root, day } = this;
    const pull = (-load * PRESS_DEPTH - this.dip) * STIFFNESS;
    this.speed += (pull - this.speed * DAMPING) * dt;
    this.dip += this.speed * dt;
    const height = BLOCK_HEIGHT + this.dip;
    centreOf(day, time, this.spot);
    const down = sunk * (BLOCK_HEIGHT + 0.03),
      top = height - down;
    const shiver = shiverOf(time, sunk);
    const x = this.spot.x + shiver,
      z = this.spot.z - shiver;
    root.position.set(x, top, z);
    const half = halfOf(day, time),
      side = half * 2;
    // 눌리면 옆으로 조금 배가 나온다(윗장은 그대로 — 닿는 자리가 보이는 그대로여야 한다)
    const bulge = side - this.dip * 0.12;
    this.stack.scale.set(bulge, height, bulge);
    this.page.scale.set(side, 1, side);
    if (this.note) {
      const front = bulge / 2 + 0.02,
        aside = half * 0.2;
      this.note.position.set(aside, -0.1, front);
    }
    this.drawRing(half, dt);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.page.material.dispose();
    this.ring.geometry.dispose();
    this.print.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private drawRing(half: number, dt: number) {
    const { ring } = this;
    ring.visible = this.ringTime >= 0;
    if (!ring.visible) return;
    this.ringTime += dt;
    const total = ring.geometry.index?.count ?? 0;
    const passed = this.ringTime / RING_SECONDS,
      share = Math.min(1, passed),
      quads = (share * total) / 6,
      drawn = Math.ceil(quads) * 6;
    ring.geometry.setDrawRange(0, drawn);
    const size = half * 0.72,
      below = half * 0.2;
    ring.scale.set(size, 1, size);
    ring.position.set(0, 0.02, below);
  }
}

/* ─── 내부 ─────────────────────────── */

// 가라앉을수록 크게 떤다(화면에서 좌우로 보이는 쪽)
function shiverOf(time: number, sunk: number): number {
  if (REDUCED_MOTION || sunk <= SHIVER_FROM) return 0;
  const grown = (sunk - SHIVER_FROM) / (1 - SHIVER_FROM),
    phase = time * 46;
  return Math.sin(phase) * SHIVER_REACH * grown;
}

import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { SockKind } from "./kinds";
import { CHEST, CHEST_FRONT, CHEST_GAP, CHEST_INSIDE, KNOB } from "./palette";
import type { Socks } from "./socks";

// 서랍장. 맨 아래 서랍이 앞으로 길게 빠져 있고, 맞춘 켤레가 한 뭉치씩 줄지어 들어간다.
// 다 차면 탁 닫힌다. 고양이는 이 위에 올라앉아 지켜보다가, 틀린 것이 쌓이면 내려와 한 켤레를 도로 꺼낸다

/** 서랍장이 선 자리(바닥 가운데)와 크기 */
const AT = new THREE.Vector3(1.12, 0, -2.08),
  WIDTH = 1.16,
  HEIGHT = 0.94,
  DEPTH = 0.52;
/** 서랍이 빠져나온 길이(m) */
const PULLED = 0.56;
/** 칸: 한 줄의 수와 칸 사이(m) */
const COLUMNS = 6,
  STEP_X = 0.165,
  STEP_Z = 0.155;

/** 고양이가 올라앉는 자리(서랍장 위) */
export const CHEST_TOP = new THREE.Vector3(1.24, HEIGHT, -2.06);
/** 고양이가 서랍을 뒤질 때 서는 자리(서랍 앞 바닥) */
export const CHEST_FOOT = new THREE.Vector3(1.02, 0, -0.98);

/** 서랍장 */
export class Dresser {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly drawer = new THREE.Group();
  private readonly tray: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly balls: THREE.Mesh[] = [];
  /** 칸마다 부푼 정도(켤레가 닿으면 1 에서 잦아든다) */
  private readonly puffs: number[] = [];
  /** 닫힌 정도(0 = 다 빠져 있다, 1 = 닫혔다)와 가려는 쪽 */
  private shut = 0;
  private wantShut = 0;

  constructor(private readonly socks: Socks) {
    this.body = buildBody();
    this.tray = buildTray();
    this.drawer.add(this.tray);
    this.root.add(this.body, this.drawer);
    this.root.position.copy(AT);
    this.update(0);
  }

  /** 그 칸의 자리(세계)를 out 에 담는다 */
  slotAt(slot: number, out: THREE.Vector3): THREE.Vector3 {
    const column = slot % COLUMNS,
      rows = slot / COLUMNS,
      row = Math.floor(rows),
      middle = (COLUMNS - 1) / 2,
      x = AT.x + (column - middle) * STEP_X,
      z = AT.z + DEPTH / 2 + 0.1 + row * STEP_Z;
    return out.set(x, 0.19, z);
  }

  /** 그 칸에 켤레 뭉치를 놓는다 */
  put(slot: number, kind: SockKind) {
    this.take(slot);
    const ball = this.socks.pairBall(kind);
    this.slotAt(slot, ball.position).sub(AT);
    this.drawer.add(ball);
    this.balls[slot] = ball;
    this.puffs[slot] = 1;
  }

  /** 그 칸의 뭉치를 뺀다(고양이가 꺼내 갔다) */
  take(slot: number) {
    const ball = this.balls[slot];
    if (!ball) return;
    ball.removeFromParent();
    delete this.balls[slot];
  }

  /** 서랍을 닫거나 연다 */
  close(isShut: boolean) {
    this.wantShut = Number(isShut);
  }

  /** 비운다(새 판) */
  empty() {
    for (let slot = 0; slot < this.balls.length; slot += 1) this.take(slot);
    this.balls.length = 0;
    this.shut = 0;
    this.wantShut = 0;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.shut += (this.wantShut - this.shut) * ease(7, dt);
    this.drawer.position.z = -this.shut * PULLED;
    for (let slot = 0; slot < this.balls.length; slot += 1) {
      const ball = this.balls[slot];
      if (!ball) continue;
      const puff = (this.puffs[slot] ?? 0) * (1 - ease(9, dt));
      this.puffs[slot] = puff;
      const size = 1 + puff * 0.7;
      ball.scale.setScalar(size);
    }
  }

  dispose() {
    this.empty();
    this.root.removeFromParent();
    for (const mesh of [this.body, this.tray]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

type Built = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

// 몸통과 닫힌 위 서랍 둘(맨 아래 칸은 서랍이 빠져나와 비어 있다)
function buildBody(): Built {
  const solid = new Solid(),
    front = DEPTH / 2,
    knobZ = front + 0.04;
  solid.box([WIDTH, 0.64, DEPTH], CHEST, { at: [0, 0.62, 0] }, 0.06);
  solid.box([WIDTH, 0.3, 0.48], CHEST_INSIDE, { at: [0, 0.15, -0.02] }, 0.03);
  solid.box([1.22, 0.06, 0.58], CHEST_FRONT, { at: [0, HEIGHT, 0] }, 0.03);
  for (const y of [0.47, 0.75]) {
    solid.box([1.04, 0.23, 0.05], CHEST_FRONT, { at: [0, y, front] }, 0.025);
    solid.ball(0.04, KNOB, { at: [-0.25, y, knobZ] });
    solid.ball(0.04, KNOB, { at: [0.25, y, knobZ] });
  }
  // 두 서랍 사이의 검은 틈
  solid.box([1.02, 0.06, 0.03], CHEST_GAP, { at: [0, 0.61, front] }, 0.005);
  for (const x of [-0.48, 0.48])
    for (const z of [-0.18, 0.18]) solid.ball(0.05, CHEST_FRONT, { at: [x, 0.03, z] });
  const glossy = toyMaterial(0.4);
  return solid.mesh(glossy);
}

// 빠져나온 맨 아래 서랍: 바닥과 양옆 벽, 앞판에 손잡이
function buildTray(): Built {
  const solid = new Solid(),
    near = DEPTH / 2 + PULLED,
    middle = near - PULLED / 2 - 0.02,
    knobZ = near + 0.04,
    length = PULLED + 0.1;
  solid.box([1.04, 0.04, length], CHEST_INSIDE, { at: [0, 0.08, middle] }, 0.015);
  solid.box([0.04, 0.2, length], CHEST, { at: [-0.52, 0.17, middle] }, 0.015);
  solid.box([0.04, 0.2, length], CHEST, { at: [0.52, 0.17, middle] }, 0.015);
  solid.box([1.12, 0.26, 0.05], CHEST_FRONT, { at: [0, 0.17, near] }, 0.025);
  solid.ball(0.04, KNOB, { at: [-0.25, 0.17, knobZ] });
  solid.ball(0.04, KNOB, { at: [0.25, 0.17, knobZ] });
  const glossy = toyMaterial(0.4);
  return solid.mesh(glossy);
}

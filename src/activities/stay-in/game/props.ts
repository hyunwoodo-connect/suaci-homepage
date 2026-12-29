import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Kind, Spot } from "./rules";
import { GOAL, spotOf, WANTS } from "./rules";

// 소품: 방에 흩어진 물건, 집게, 이불, 고양이

/** 집게 끝이 바닥에서 뜬 높이(m) */
const CLAW_Y = 0.1;

/** 방에 흩어진 물건들과 끌어다 놓은 더미 */
export class Goods {
  readonly root = new THREE.Group();
  /** 지금 원하는 물건을 알리는 고리 */
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly material = toyMaterial();
  private readonly items: THREE.Object3D[] = [];
  private readonly spot: Spot = { x: 0, z: 0 };

  constructor() {
    for (const want of WANTS) {
      const item = this.build(want.kind);
      this.items.push(item);
      this.root.add(item);
    }
    const shape = new THREE.RingGeometry(0.2, 0.26, 32),
      paint = new THREE.MeshBasicMaterial({ color: "#0b5c35", transparent: true });
    this.ring = new THREE.Mesh(shape, paint);
    this.ring.rotation.x = -Math.PI / 2;
    this.root.add(this.ring);
  }

  /** got: 끌어온 수. reel: 끌려오는 중인 물건이 손까지 온 정도(0..1, 없으면 -1). claw: 집게 끝 */
  update(got: number, time: number, reel: number, claw: Spot) {
    for (let index = 0; index < GOAL; index += 1) {
      const item = this.items[index];
      if (index < got) {
        this.pile(item, index);
        continue;
      }
      const spot = spotOf(index, time, this.spot),
        isReeling = index === got && reel >= 0;
      if (isReeling) item.position.set(claw.x, CLAW_Y, claw.z);
      else item.position.set(spot.x, 0, spot.z);
      item.rotation.y = index * 1.3;
      item.scale.setScalar(1);
    }
    const isShown = got < GOAL && reel < 0;
    this.ring.visible = isShown;
    if (!isShown) return;
    const spot = spotOf(got, time, this.spot),
      beatPhase = time * 6,
      beat = Math.sin(beatPhase),
      size = 1 + beat * 0.12;
    this.ring.position.set(spot.x, 0.035, spot.z);
    this.ring.scale.setScalar(size);
    this.ring.material.opacity = 0.75 + beat * 0.2;
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    this.ring.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 끌어온 물건은 이불 둘레에 반원으로 늘어놓는다
  private pile(item: THREE.Object3D, index: number) {
    const turn = (index / (GOAL - 1) - 0.5) * 2.6,
      x = Math.sin(turn) * 0.72,
      z = Math.cos(turn) * 0.5 - 0.05;
    item.position.set(x, 0.22, z);
    item.rotation.y = turn;
    item.scale.setScalar(0.85);
  }

  private build(kind: Kind): THREE.Object3D {
    const solid = new Solid();
    if (kind === "remote")
      solid
        .box([0.1, 0.035, 0.26], "#4a4a5a", { at: [0, 0.02, 0] }, 0.015)
        .ball(0.018, "#ff5a5a", { at: [0, 0.045, 0.08] })
        .ball(0.014, "#ffffff", { at: [0, 0.045, 0.02] })
        .ball(0.014, "#ffffff", { at: [0, 0.045, -0.04] });
    if (kind === "tangerine" || kind === "roller")
      solid
        .ball(0.085, "#ff9a2e", { at: [0, 0.08, 0], size: [1, 0.86, 1] })
        .ball(0.02, "#4f9a4a", { at: [0, 0.15, 0] });
    if (kind === "phone")
      solid
        .box([0.13, 0.02, 0.24], "#2e2e3a", { at: [0, 0.012, 0] }, 0.01)
        .box([0.11, 0.006, 0.2], "#9be7ff", { at: [0, 0.024, 0] }, 0.002);
    if (kind === "snack")
      solid
        .box([0.2, 0.06, 0.26], "#ff5a7a", { at: [0, 0.035, 0] }, 0.028)
        .box([0.12, 0.01, 0.1], "#fff2a8", { at: [0, 0.066, 0] }, 0.004);
    if (kind === "charger")
      solid
        .box([0.08, 0.06, 0.08], "#ffffff", { at: [0, 0.03, 0] }, 0.02)
        .tube(0.012, 0.012, 0.26, "#ffffff", { at: [0, 0.015, 0.16], turn: [1.5708, 0, 0] });
    if (kind === "book")
      solid
        .box([0.22, 0.05, 0.28], "#6c8cff", { at: [0, 0.025, 0] }, 0.012)
        .box([0.2, 0.04, 0.26], "#fffaf0", { at: [0.012, 0.025, 0] }, 0.006);
    if (kind === "mask")
      solid
        .box([0.26, 0.03, 0.1], "#b39dff", { at: [0, 0.018, 0] }, 0.014)
        .ball(0.02, "#ffffff", { at: [0.06, 0.036, 0] })
        .ball(0.02, "#ffffff", { at: [-0.06, 0.036, 0] });
    if (kind === "doll")
      solid
        .ball(0.1, "#ffd0a8", { at: [0, 0.1, 0] })
        .ball(0.04, "#ffd0a8", { at: [0.08, 0.18, 0] })
        .ball(0.04, "#ffd0a8", { at: [-0.08, 0.18, 0] })
        .ball(0.014, "#3a2a20", { at: [0.035, 0.12, 0.09] })
        .ball(0.014, "#3a2a20", { at: [-0.035, 0.12, 0.09] });
    if (kind === "tissue")
      solid
        .box([0.24, 0.1, 0.13], "#8fd6c0", { at: [0, 0.05, 0] }, 0.02)
        .box([0.08, 0.07, 0.02], "#ffffff", { at: [0, 0.13, 0], turn: [0, 0, 0.3] }, 0.008);
    if (kind === "sock")
      solid
        .box([0.09, 0.05, 0.22], "#ffd23f", { at: [0, 0.03, 0] }, 0.024)
        .box([0.09, 0.12, 0.08], "#ffd23f", { at: [0, 0.07, -0.08] }, 0.024)
        .box([0.092, 0.03, 0.082], "#ff7a59", { at: [0, 0.13, -0.08] }, 0.01);
    if (kind === "delivery")
      solid
        .box([0.3, 0.26, 0.2], "#e9c08a", { at: [0, 0.13, 0] }, 0.02)
        .box([0.16, 0.012, 0.02], "#b5895a", { at: [0, 0.3, 0] }, 0.004)
        .box([0.14, 0.1, 0.006], "#ff5a5a", { at: [0, 0.14, 0.102] }, 0.002);
    return solid.mesh(this.material);
  }
}

/** 집게: 손에서 집게 끝까지 늘어나는 자루와 끝의 두 갈래 */
export class Grabber {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly shaft: THREE.Mesh;
  private readonly claw: THREE.Mesh;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly way = new THREE.Vector3();
  private readonly end = new THREE.Vector3();

  constructor() {
    this.shaft = new Solid()
      .tube(0.016, 0.016, 1, "#ff8a5c", { at: [0, 0.5, 0] })
      .mesh(this.material);
    this.claw = new Solid()
      .ball(0.035, "#ffd23f", { at: [0, 0, 0] })
      .box([0.02, 0.09, 0.03], "#ffd23f", { at: [0.045, 0.05, 0], turn: [0, 0, -0.5] }, 0.008)
      .box([0.02, 0.09, 0.03], "#ffd23f", { at: [-0.045, 0.05, 0], turn: [0, 0, 0.5] }, 0.008)
      .mesh(this.material);
    this.root.add(this.shaft, this.claw);
  }

  /** from: 손(세계 좌표), claw: 집게 끝의 바닥 자리. squeeze: 집은 정도(0..1) */
  aim(from: THREE.Vector3, claw: Spot, squeeze: number) {
    this.end.set(claw.x, CLAW_Y, claw.z);
    this.way.copy(this.end).sub(from);
    const span = this.way.length(),
      long = Math.max(0.02, span);
    this.way.divideScalar(long);
    this.shaft.position.copy(from);
    this.shaft.quaternion.setFromUnitVectors(this.up, this.way);
    this.shaft.scale.set(1, long, 1);
    this.claw.position.copy(this.end);
    this.claw.quaternion.copy(this.shaft.quaternion);
    const pinch = 1 - squeeze * 0.45;
    this.claw.scale.set(pinch, 1, 1);
  }

  dispose() {
    this.shaft.geometry.dispose();
    this.claw.geometry.dispose();
    this.material.dispose();
  }
}

/** 이불: 아바타를 덮은 둥근 덩이. 벗겨지면 뒤로 흘러내린다 */
export class Blanket {
  readonly root: THREE.Mesh;
  private readonly material = toyMaterial(0.7);
  private off = 0;

  constructor() {
    const around = Math.PI * 2,
      half = Math.PI / 2;
    const dome = new THREE.SphereGeometry(0.6, 28, 18, 0, around, 0, half);
    this.root = new Solid()
      .add(dome, "#8fb8ff", { size: [1.05, 1.22, 0.95] })
      .ball(0.07, "#ffffff", { at: [0.3, 0.5, 0.42], size: [1, 1, 0.3] })
      .ball(0.06, "#ffffff", { at: [-0.34, 0.3, 0.46], size: [1, 1, 0.3] })
      .ball(0.05, "#ffffff", { at: [0.05, 0.22, 0.56], size: [1, 1, 0.3] })
      .mesh(this.material);
    this.root.position.set(0, 0.2, -0.05);
  }

  /** isOff: 벗겨졌는가. breath: 숨결(초) */
  update(dt: number, isOff: boolean, time: number) {
    const goal = isOff ? 1 : 0,
      quick = dt * 9,
      ease = Math.min(1, quick);
    this.off += (goal - this.off) * ease;
    const breathPhase = time * 2.2;
    const breath = Math.sin(breathPhase) * 0.012,
      tall = 1 - this.off * 0.6 + breath,
      back = -0.05 - this.off * 0.75,
      low = 0.2 - this.off * 0.05;
    this.root.position.set(0, low, back);
    this.root.scale.set(1, tall, 1);
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

/** 고양이: 판(rules)이 정한 자리로 다닌다 */
export class Cat {
  readonly root: THREE.Mesh;
  private readonly material = toyMaterial();
  private readonly last: Spot = { x: 0, z: 0 };
  private jump = 0;

  constructor() {
    this.root = toyCat(this.material, "#f2a65a");
  }

  /** 집게를 덮쳤다 */
  pounce() {
    this.jump = 1;
  }

  update(dt: number, at: Spot, time: number, isAsleep: boolean) {
    const movedX = at.x - this.last.x,
      movedZ = at.z - this.last.z,
      isMoving = Math.hypot(movedX, movedZ) > 0.0005;
    if (isMoving) this.root.rotation.y = Math.atan2(movedX, movedZ);
    this.last.x = at.x;
    this.last.z = at.z;
    const calmer = this.jump - dt * 2.4;
    this.jump = Math.max(0, calmer);
    const arc = this.jump * Math.PI,
      hop = Math.sin(arc) * 0.3,
      trotPhase = time * 15,
      step = Math.sin(trotPhase),
      trot = isMoving ? Math.abs(step) * 0.03 : 0,
      y = hop + trot;
    this.root.position.set(at.x, y, at.z);
    // 자는 동안은 납작 엎드려 숨만 쉰다
    const breathPhase = time * 2,
      breath = Math.sin(breathPhase) * 0.03,
      flat = isAsleep ? 0.62 + breath : 1;
    this.root.scale.set(1, flat, 1);
  }

  dispose() {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}

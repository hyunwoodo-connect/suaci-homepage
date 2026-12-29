import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Kind, Round, Spot } from "./rules";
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

  /** reel: 끌려오는 중인 물건이 손까지 온 정도(0..1, 없으면 -1). claw: 집게 끝 */
  update(round: Round, reel: number, claw: Spot) {
    const { got, time } = round;
    for (let index = 0; index < GOAL; index += 1) {
      const item = this.items[index];
      if (index < got) {
        this.pile(item, index);
        continue;
      }
      const spot = spotOf(round, index, this.spot),
        isReeling = index === got && reel >= 0;
      if (isReeling) item.position.set(claw.x, CLAW_Y, claw.z);
      else item.position.set(spot.x, 0, spot.z);
      item.rotation.y = index * 1.3;
      item.scale.setScalar(1);
    }
    const isShown = got < GOAL && reel < 0;
    this.ring.visible = isShown;
    if (!isShown) return;
    const spot = spotOf(round, got, this.spot),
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

  // 끌어온 물건은 이불 밖, 매트리스 양옆에 두 줄로 늘어놓는다(이불에 박히지 않게)
  private pile(item: THREE.Object3D, index: number) {
    const side = index % 2 === 0 ? -1 : 1,
      slot = (index - (index % 2)) / 2,
      column = slot % 2,
      row = (slot - column) / 2,
      x = side * (0.8 + column * 0.24),
      z = 0.2 - row * 0.22;
    item.position.set(x, 0.22, z);
    item.rotation.y = side * 0.4;
    item.scale.setScalar(0.8);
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
    if (kind === "cup")
      solid
        .tube(0.06, 0.05, 0.11, "#ffffff", { at: [0, 0.055, 0] })
        .tube(0.05, 0.05, 0.01, "#8a5a3c", { at: [0, 0.106, 0] })
        .ring(0.03, 0.01, "#ffffff", { at: [0.075, 0.06, 0] });
    if (kind === "glasses")
      solid
        .ring(0.045, 0.01, "#3a3a44", { at: [0.055, 0.02, 0], turn: [1.5708, 0, 0] })
        .ring(0.045, 0.01, "#3a3a44", { at: [-0.055, 0.02, 0], turn: [1.5708, 0, 0] });
    if (kind === "cushion") solid.box([0.26, 0.09, 0.26], "#ffb3c7", { at: [0, 0.05, 0] }, 0.045);
    if (kind === "tablet")
      solid
        .box([0.2, 0.02, 0.28], "#3a3a44", { at: [0, 0.012, 0] }, 0.01)
        .box([0.17, 0.006, 0.24], "#c7b8ff", { at: [0, 0.024, 0] }, 0.002);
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

/** 이불 앞에서 집게가 나오는 자리(m): 이불에 감싼 주먹이 여기 있다 */
export const FIST = { y: 0.46, z: 0.55 } as const;

/** 이불: 아바타를 목 아래까지 다 덮는다. 팔은 이불 속에 있고, 이불에 감싼 주먹만 앞으로 볼록 나와 집게를 쥔다 */
export class Blanket {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.75);
  private readonly cover: THREE.Mesh;
  private readonly fist: THREE.Mesh;
  private off = 0;

  constructor() {
    const around = Math.PI * 2,
      half = Math.PI / 2;
    const dome = new THREE.SphereGeometry(0.6, 28, 18, 0, around, 0, half);
    this.cover = new Solid()
      .add(dome, "#8fb8ff", { size: [1.05, 1.13, 0.95] })
      .ring(0.6, 0.05, "#7aa6f5", { at: [0, 0.03, 0], turn: [1.5708, 0, 0], size: [1.05, 0.95, 1] })
      .ring(0.2, 0.075, "#a9c9ff", {
        at: [0, 0.66, 0.02],
        turn: [1.5708, 0, 0],
        size: [1.15, 1, 1],
      })
      // 바닥에 퍼진 자락과 접힌 주름 — 종 모양이 아니라 뒤집어쓴 이불로 읽히게
      .ball(0.26, "#8fb8ff", { at: [-0.5, 0.02, 0.22], size: [1.2, 0.42, 1] })
      .ball(0.24, "#7aa6f5", { at: [0.52, 0.02, 0.16], size: [1.15, 0.4, 1.1] })
      .ball(0.28, "#8fb8ff", { at: [0.1, 0.02, -0.5], size: [1.5, 0.4, 1] })
      .ball(0.2, "#a9c9ff", { at: [-0.3, 0.02, 0.5], size: [1.3, 0.36, 0.9] })
      .ball(0.2, "#7aa6f5", { at: [0.34, 0.02, 0.48], size: [1.2, 0.36, 0.9] })
      .ball(0.16, "#a9c9ff", { at: [-0.34, 0.36, 0.3], size: [0.5, 1.5, 0.45] })
      .ball(0.16, "#7aa6f5", { at: [0.36, 0.34, 0.28], size: [0.45, 1.4, 0.45] })
      .mesh(this.material);
    this.cover.position.set(0, 0.2, -0.05);
    this.fist = new Solid().ball(0.1, "#8fb8ff", { size: [1, 0.9, 1] }).mesh(this.material);
    this.root.add(this.cover, this.fist);
  }

  /** isOff: 추위에 떠는가(너무 멀리 뻗었다). aside: 집게가 향하는 좌우(-1..1) — 주먹이 그쪽으로 간다 */
  update(dt: number, isOff: boolean, time: number, aside: number) {
    const goal = isOff ? 1 : 0,
      quick = dt * 9,
      ease = Math.min(1, quick);
    this.off += (goal - this.off) * ease;
    const breathPhase = time * 2.2;
    const breath = Math.sin(breathPhase) * 0.012,
      tall = 1 - this.off * 0.05 + breath;
    // 벗겨져도 몸을 드러내지 않는다 — 이불째 오들오들 떤다. 뻗는 쪽으로는 살짝 기운다
    const shiverPhase = time * 38,
      shiver = Math.sin(shiverPhase) * 0.035 * this.off,
      lean = -aside * 0.07 * (1 - this.off);
    this.cover.scale.set(1, tall, 1);
    this.cover.position.x = shiver;
    this.cover.rotation.z = lean + shiver;
    const x = aside * 0.24 + shiver;
    this.fist.position.set(x, FIST.y, FIST.z);
  }

  /** 집게를 쥔 자리(세계 좌표) */
  grip(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.fist.position);
  }

  dispose() {
    this.cover.geometry.dispose();
    this.fist.geometry.dispose();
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

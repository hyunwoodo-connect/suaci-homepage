import * as THREE from "three";

import { clamp } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import type { ThingKind } from "./town";

// 눈덩이의 그림: 울퉁불퉁한 공에 주운 것이 반쯤 박혀 같이 돈다. 발밑과 바닥으로 오는 것은 눈 속으로 눌려 들어간다

/** 눈덩이가 눈에 파묻힌 깊이(m) */
export const SUNK = 0.1;
/** 한 눈덩이에 보이는 것의 수 */
const MOST = 9;
const QUARTER = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);

interface Stuck {
  mesh: THREE.Object3D;
  /** 공에서 박힌 쪽 · 박힐 때의 반지름 */
  way: THREE.Vector3;
  r: number;
}

/** 눈덩이 하나 */
export class Snowball {
  readonly root = new THREE.Group();
  private readonly core: THREE.Mesh;
  private readonly spin = new THREE.Group();
  private readonly stuck: Stuck[] = [];
  private r = 1;
  private readonly axis = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly way = new THREE.Vector3();

  constructor(toy: THREE.Material, snow: THREE.Material) {
    const shape = new THREE.IcosahedronGeometry(1, 9);
    lump(shape);
    this.core = new THREE.Mesh(shape, snow);
    this.core.castShadow = true;
    this.core.receiveShadow = true;
    // 구르는 것이 보이게 낙엽과 잔가지가 묻어 있다
    const specks = new Solid();
    const leaves = ["#ffb347", "#ff8a5c", "#a9744a", "#7fb85a"];
    for (let i = 0; i < 13; i += 1) {
      const y = 1 - (i + 0.5) * (2 / 13),
        squared = 1 - y * y,
        round = Math.sqrt(squared),
        angle = i * 2.4,
        x = Math.cos(angle) * round * 0.985,
        z = Math.sin(angle) * round * 0.985,
        low = y * 0.985,
        leaf = leaves[i % leaves.length],
        size = 0.05 + (i % 3) * 0.016;
      specks.ball(size, leaf, { at: [x, low, z] });
    }
    const dots = specks.mesh(toy);
    dots.castShadow = false;
    this.core.add(dots);
    this.spin.add(this.core);
    this.root.add(this.spin);
  }

  /** 반지름 r 로 그 자리에 놓는다(가운데의 높이는 y) */
  put(x: number, y: number, z: number, r: number) {
    this.r = r;
    this.root.position.set(x, y, z);
    this.core.scale.setScalar(r);
    this.nestle();
  }

  /** (dx, dz)만큼 구른다 */
  roll(dx: number, dz: number) {
    const far = Math.hypot(dx, dz);
    if (far < 1e-5) return;
    const angle = far / this.r;
    this.axis.set(dz, 0, -dx).normalize();
    this.turn.setFromAxisAngle(this.axis, angle);
    this.spin.quaternion.premultiply(this.turn);
  }

  /** 땅의 (dx, dz) 쪽에서 닿은 것이 박힌다. 오래된 것은 눈에 덮인다 */
  stick(mesh: THREE.Mesh, kind: ThingKind, dx: number, dz: number) {
    // 양동이는 옆으로 뉘어 박힌다 — 세우면 파묻혔을 때 테만 고리처럼 남는다
    if (kind === "bucket") mesh.geometry.rotateX(QUARTER).translate(0, 0.14, -0.16);
    const way = new THREE.Vector3(dx, -0.25, dz).normalize();
    this.turn.copy(this.spin.quaternion).invert();
    way.applyQuaternion(this.turn);
    mesh.quaternion.setFromUnitVectors(UP, way);
    this.spin.add(mesh);
    this.stuck.push({ mesh, way, r: this.r });
    if (this.stuck.length > MOST) this.drop(0);
    this.nestle();
  }

  /** 눈이 떨어질 때 마지막에 붙은 것도 떨어진다 */
  shed() {
    const last = this.stuck.length - 1;
    if (last >= 0) this.drop(last);
  }

  /** 얼굴이 놓일 앞쪽을 비운다 */
  clearFront() {
    for (let i = this.stuck.length - 1; i >= 0; i -= 1) {
      this.way.copy(this.stuck[i].way).applyQuaternion(this.spin.quaternion);
      if (this.way.z > 0.1) this.drop(i);
    }
  }

  /** 새 눈덩이로: 붙은 것을 모두 뗀다 */
  bare() {
    while (this.stuck.length > 0) this.drop(0);
    this.spin.quaternion.identity();
  }

  /* ─── 내부 ─────────────────────────── */

  private drop(at: number) {
    const [gone] = this.stuck.splice(at, 1);
    gone.mesh.removeFromParent();
    gone.mesh.traverse((each) => {
      if (each instanceof THREE.Mesh) each.geometry.dispose();
    });
  }

  // 박힌 것의 깊이: 허리 둘레에서는 튀어나오고, 꼭대기(발밑)와 바닥에서는 눈 속으로 들어간다
  private nestle() {
    for (const { mesh, way, r } of this.stuck) {
      this.way.copy(way).applyQuaternion(this.spin.quaternion);
      const top = THREE.MathUtils.smoothstep(this.way.y, 0.3, 0.62),
        low = -this.way.y,
        bottom = THREE.MathUtils.smoothstep(low, 0.4, 0.75),
        pressed = Math.max(top, bottom),
        grown = this.r - r,
        buried = Math.max(0, grown) * 0.55 + 0.05,
        depth = buried + pressed * 0.6,
        out = this.r - depth;
      mesh.position.copy(way).multiplyScalar(out);
      mesh.visible = pressed < 0.98;
    }
  }
}

/** 붙는 것의 모양(발밑이 원점, 위로 눕혀 놓은 모양) */
export function thingShape(kind: ThingKind, toy: THREE.Material): THREE.Mesh {
  const quarter = Math.PI / 2,
    solid = new Solid();
  if (kind === "mitten") {
    solid
      .ball(0.13, "#ff6f91", { at: [0, 0.07, 0.03], size: [1, 0.6, 1.25] })
      .ball(0.055, "#ff6f91", { at: [0.14, 0.07, 0], size: [1.2, 0.8, 1] })
      .tube(0.1, 0.1, 0.09, "#ffffff", { at: [0, 0.07, -0.16], turn: [quarter, 0, 0] });
  } else if (kind === "hat") {
    solid
      .ball(0.17, "#4db8ff", { at: [0, 0.07, 0], size: [1, 1.05, 1] })
      .ring(0.155, 0.045, "#ffffff", { at: [0, 0.06, 0], turn: [quarter, 0, 0] })
      .ball(0.06, "#ffffff", { at: [0, 0.27, 0] });
  } else if (kind === "bag") {
    solid
      .box([0.4, 0.13, 0.28], "#a8683c", { at: [0, 0.09, 0] }, 0.04)
      .box([0.41, 0.05, 0.06], "#7d4a28", { at: [0, 0.12, 0.08] }, 0.02)
      .ball(0.03, "#ffd23f", { at: [0, 0.16, 0.08] })
      .ring(0.07, 0.02, "#7d4a28", { at: [0, 0.09, -0.16], turn: [quarter, 0, 0] });
  } else if (kind === "shovel") {
    solid
      .box([0.36, 0.06, 0.38], "#ff8a3d", { at: [0, 0.08, 0.32], turn: [-0.12, 0, 0] }, 0.03)
      .tube(0.028, 0.028, 0.66, "#d9a066", { at: [0, 0.1, -0.16], turn: [quarter, 0, 0] })
      .box([0.2, 0.05, 0.05], "#ff8a3d", { at: [0, 0.1, -0.5] }, 0.02);
  } else if (kind === "bucket") {
    solid
      .tube(0.2, 0.15, 0.3, "#4fd68b", { at: [0, 0.17, 0] })
      .ring(0.2, 0.025, "#2faf6a", { at: [0, 0.32, 0], turn: [quarter, 0, 0] })
      .tube(0.18, 0.18, 0.02, "#f4f8ff", { at: [0, 0.32, 0] });
  } else if (kind === "sled") {
    solid
      .box([0.42, 0.06, 0.95], "#e8504f", { at: [0, 0.2, 0] }, 0.03)
      .box([0.06, 0.07, 1.05], "#ffd9a0", { at: [0.16, 0.06, 0] }, 0.03)
      .box([0.06, 0.07, 1.05], "#ffd9a0", { at: [-0.16, 0.06, 0] }, 0.03)
      .box([0.06, 0.16, 0.06], "#ffd9a0", { at: [0.16, 0.12, 0.3] }, 0.02)
      .box([0.06, 0.16, 0.06], "#ffd9a0", { at: [-0.16, 0.12, 0.3] }, 0.02);
  } else {
    // 자전거: 옆으로 쓰러져 있다
    solid
      .ring(0.23, 0.042, "#3a4152", { at: [0, 0.08, 0.38], turn: [quarter, 0, 0] })
      .ring(0.23, 0.042, "#3a4152", { at: [0, 0.08, -0.38], turn: [quarter, 0, 0] })
      .tube(0.045, 0.045, 0.05, "#ffffff", { at: [0, 0.08, 0.38] })
      .tube(0.045, 0.045, 0.05, "#ffffff", { at: [0, 0.08, -0.38] })
      .tube(0.032, 0.032, 0.5, "#ffc93c", { at: [0.17, 0.1, 0.04], turn: [quarter, 0, 0] })
      .tube(0.032, 0.032, 0.42, "#ffc93c", { at: [0.1, 0.1, 0.12], turn: [quarter, 0, 0.95] })
      .tube(0.032, 0.032, 0.36, "#ffc93c", { at: [0.1, 0.1, -0.26], turn: [quarter, 0, -0.7] })
      .tube(0.028, 0.028, 0.34, "#ffc93c", { at: [0.18, 0.1, 0.33], turn: [quarter, 0, -1.3] })
      .box([0.08, 0.1, 0.2], "#e8504f", { at: [0.31, 0.11, -0.18] }, 0.03)
      .box([0.05, 0.3, 0.05], "#3a4152", { at: [0.34, 0.15, 0.29] }, 0.02);
  }
  return solid.mesh(toy);
}

/** 눈덩이의 재질 */
export function snowMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
}

/* ─── 내부 ─────────────────────────── */

// 손으로 뭉친 듯 울퉁불퉁하게, 파인 데는 푸르스름하게
function lump(shape: THREE.BufferGeometry) {
  const at = shape.attributes.position,
    numbers = at.count * 3,
    paint = new Float32Array(numbers),
    fresh = new THREE.Color("#ffffff"),
    dent = new THREE.Color("#cbdcf6"),
    tint = new THREE.Color(),
    spot = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 1) {
    spot.fromBufferAttribute(at, i).normalize();
    const { x, y, z } = spot;
    const waveA = x * 5.1 + y * 2.3,
      waveB = y * 4.7 - z * 3.1,
      waveC = z * 5.3 + x * 1.9,
      wave = Math.sin(waveA) * Math.sin(waveB) * Math.sin(waveC);
    const long = 1 + Math.min(0, wave) * 0.055;
    const deep = -wave * 2.6,
      share = clamp(deep, 0, 1),
      from = i * 3;
    tint.copy(fresh).lerp(dent, share);
    paint.set([tint.r, tint.g, tint.b], from);
    spot.multiplyScalar(long);
    at.setXYZ(i, spot.x, spot.y, spot.z);
  }
  const colors = new THREE.BufferAttribute(paint, 3);
  shape.setAttribute("color", colors);
  smooth(shape);
}

// 꼭짓점을 나눠 가진 면이 매끈하게 이어지도록 법선을 가운데에서 바깥으로 둔다
function smooth(shape: THREE.BufferGeometry) {
  const at = shape.attributes.position,
    up = shape.attributes.normal,
    spot = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 1) {
    spot.fromBufferAttribute(at, i).normalize();
    up.setXYZ(i, spot.x, spot.y, spot.z);
  }
}

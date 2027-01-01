import * as THREE from "three";

import { clamp } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

// 눈덩이의 그림: 울퉁불퉁한 공에 주운 당근·모자·목도리가 반쯤 박혀 같이 돈다. 발밑과 바닥으로 오는 것은 눈 속으로 눌려 들어간다

/** 눈덩이가 눈에 파묻힌 깊이(m) */
export const SUNK = 0.1;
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
  stick(mesh: THREE.Mesh, dx: number, dz: number) {
    const way = new THREE.Vector3(dx, -0.25, dz).normalize();
    this.turn.copy(this.spin.quaternion).invert();
    way.applyQuaternion(this.turn);
    mesh.quaternion.setFromUnitVectors(UP, way);
    this.spin.add(mesh);
    this.stuck.push({ mesh, way, r: this.r });
    this.nestle();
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

import * as THREE from "three";

import type { Spot } from "./course";
import { BLUE, PAPER, RED, SUN, TYPE } from "./palette";

// 순간의 효과: 흩어지는 종잇조각, 뜯겨 날아가는 날짜, 떨어진 자리의 찢긴 구멍, 어디에 닿을지 보여 주는 점선

/** 한 번에 날 수 있는 조각 수 */
const MAX_BITS = 90;
const GRAVITY = 9;
/** 서 있는 종이를 눕히는 각 */
const FLAT = -Math.PI / 2;

/** 색종이의 색 묶음 */
export const CONFETTI = {
  plain: [PAPER, PAPER, TYPE],
  perfect: [RED, RED, PAPER],
  weekend: [RED, BLUE, SUN, PAPER],
} as const;

/** 조각 하나(만들어 둔 것을 돌려 쓴다) */
interface Bit {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  size: number;
  left: number;
}

/** 흩어지는 종잇조각들 */
export class Bits {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly bits: Bit[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private next = 0;

  constructor() {
    const shape = new THREE.PlaneGeometry(1, 0.62);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(shape, material, MAX_BITS);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX_BITS; i += 1) {
      this.bits.push({
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        turn: new THREE.Vector3().randomDirection().multiplyScalar(8),
        size: 0,
        left: 0,
      });
      this.mesh.setColorAt(i, this.color);
    }
    this.hideAll();
  }

  /** 그 자리에서 count 조각을 흩뿌린다. out: 옆으로 · up: 위로 퍼지는 빠르기 */
  burst(
    at: THREE.Vector3,
    count: number,
    look: { colors: readonly string[]; size: number; out: number; up: number },
  ) {
    for (let i = 0; i < count; i += 1) {
      const slot = this.next;
      this.next = (this.next + 1) % MAX_BITS;
      const bit = this.bits[slot];
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6,
        out = look.out * (0.6 + Math.random() * 0.8),
        up = look.up * (0.5 + Math.random() * 0.8);
      bit.at.copy(at);
      const speedX = Math.cos(angle) * out,
        speedZ = Math.sin(angle) * out;
      bit.speed.set(speedX, up, speedZ);
      bit.size = look.size * (0.7 + Math.random() * 0.7);
      bit.left = 0.7 + Math.random() * 0.5;
      const color = look.colors[i % look.colors.length];
      this.color.set(color);
      this.mesh.setColorAt(slot, this.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    const { bits, dummy, mesh } = this;
    let isAny = false;
    bits.forEach((bit, i) => {
      if (bit.left <= 0) return;
      isAny = true;
      bit.left -= dt;
      const falling = bit.speed.y - GRAVITY * dt;
      // 종이는 천천히 떨어진다
      bit.speed.y = Math.max(-1.8, falling);
      bit.at.addScaledVector(bit.speed, dt);
      bit.at.y = Math.max(0.03, bit.at.y);
      const fading = bit.left * 5,
        shown = Math.min(1, fading),
        size = bit.size * Math.max(0, shown);
      const rx = bit.turn.x * bit.left,
        ry = bit.turn.y * bit.left,
        rz = bit.turn.z * bit.left;
      dummy.position.copy(bit.at);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.visible = isAny;
    mesh.instanceMatrix.needsUpdate = isAny;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private hideAll() {
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_BITS; i += 1) this.mesh.setMatrixAt(i, this.dummy.matrix);
  }
}

/** 날아가는 날짜 한 장이 떠 있는 시간(초) */
const FLIGHT = 1.15;

/** 뜯겨 날아가는 날짜 */
export class TornPages {
  readonly root = new THREE.Group();
  private readonly shape = curlPage();
  private readonly pages: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
    side: number;
    left: number;
    size: number;
  }[] = [];
  private next = 0;

  constructor() {
    for (let i = 0; i < 3; i += 1) {
      const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.shape, material);
      mesh.castShadow = true;
      mesh.visible = false;
      this.root.add(mesh);
      this.pages.push({ mesh, side: 1, left: 0, size: 1 });
    }
  }

  /** 그 자리의 날짜가 뜯겨 날아간다. side: 화면 오른쪽(1)·왼쪽(-1) */
  fly(picture: THREE.Texture, at: THREE.Vector3, size: number, side: number) {
    const page = this.pages[this.next];
    this.next = (this.next + 1) % this.pages.length;
    page.mesh.position.copy(at);
    page.mesh.material.map = picture;
    page.mesh.material.needsUpdate = true;
    page.mesh.visible = true;
    Object.assign(page, { side, size, left: FLIGHT });
  }

  update(dt: number) {
    for (const page of this.pages) {
      if (page.left <= 0) continue;
      page.left -= dt;
      const u = 1 - page.left / FLIGHT;
      const { mesh, side } = page;
      const drift = side * dt * (1.2 + u * 2.4);
      mesh.position.x += drift;
      mesh.position.z -= drift;
      mesh.position.y += dt * (3.1 - u * 3.6);
      const phase = u * 13,
        flutter = Math.sin(phase) * 0.5,
        pitch = u * 2.6,
        roll = side * u * -3.4;
      mesh.rotation.set(pitch, flutter, roll);
      const fading = page.left * 4,
        fade = Math.min(1, fading),
        size = page.size * fade;
      mesh.scale.set(size, size, size);
      mesh.visible = page.left > 0;
    }
  }

  /** 모두 거둔다(판을 새로 깔면 그림이 사라진다) */
  clear() {
    for (const page of this.pages) {
      page.left = 0;
      page.mesh.visible = false;
      page.mesh.material.map = null;
    }
  }

  dispose() {
    this.shape.dispose();
    for (const page of this.pages) page.mesh.material.dispose();
  }
}

/** 찢긴 구멍이 열려 있는 시간(초) */
const RIP_SECONDS = 0.75;

/** 떨어진 자리에 뚫리는 구멍: 검은 속과 둘레로 젖혀진 종이 */
export class Rip {
  readonly root = new THREE.Group();
  private readonly flaps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly hole: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private left = 0;

  constructor() {
    const { hole, flaps } = tornHole();
    const dark = new THREE.MeshBasicMaterial({ color: "#39424e" });
    this.hole = new THREE.Mesh(hole, dark);
    const paper = new THREE.MeshLambertMaterial({ color: PAPER, side: THREE.DoubleSide });
    this.flaps = new THREE.Mesh(flaps, paper);
    this.flaps.castShadow = true;
    this.hole.position.y = 0.016;
    this.root.add(this.hole, this.flaps);
    this.root.visible = false;
  }

  /** 그 자리에 뚫린다 */
  open(at: Spot) {
    this.root.position.set(at.x, 0, at.z);
    this.root.rotation.y = Math.random() * 6;
    this.left = RIP_SECONDS;
  }

  update(dt: number) {
    this.left -= dt;
    this.root.visible = this.left > 0;
    if (!this.root.visible) return;
    const opening = (RIP_SECONDS - this.left) * 14,
      closing = this.left * 7;
    const size = Math.min(1, opening, closing);
    this.root.scale.set(size, size, size);
  }

  dispose() {
    for (const mesh of [this.flaps, this.hole]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** 점선의 점 수와 사이(m) */
const AIM_DOTS = 14,
  AIM_GAP = 0.3;

/** 모으는 동안 닿을 자리를 보여 주는 점선 */
export class AimLine {
  readonly mesh: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const shape = new THREE.CircleGeometry(1, 20);
    shape.rotateX(FLAT);
    // 칸에 가려지지 않게 맨 위에 그린다
    const material = new THREE.MeshBasicMaterial({ color: RED, depthTest: false });
    this.mesh = new THREE.InstancedMesh(shape, material, AIM_DOTS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  hide() {
    this.mesh.visible = false;
  }

  /** from 에서 to 까지 점을 찍고 끝을 크게 */
  show(from: Spot, to: Spot, height: number) {
    const dx = to.x - from.x,
      dz = to.z - from.z,
      length = Math.hypot(dx, dz);
    this.mesh.visible = length > 0.2;
    if (!this.mesh.visible) return;
    const steps = length / AIM_GAP,
      needed = Math.ceil(steps),
      count = Math.min(AIM_DOTS, needed);
    for (let i = 0; i < count; i += 1) {
      // 끝에서부터 거꾸로 찍어 큰 점이 늘 닿을 자리에 있다
      const back = 1 - (i * AIM_GAP) / length;
      const size = i === 0 ? 0.13 : 0.04;
      const x = from.x + dx * back,
        z = from.z + dz * back;
      this.dummy.position.set(x, height, z);
      this.dummy.scale.setScalar(size);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 끝이 말린 종이 한 장(누워 있다)
function curlPage(): THREE.BufferGeometry {
  const page = new THREE.PlaneGeometry(1, 1, 1, 10);
  page.rotateX(FLAT);
  const at = page.attributes.position;
  for (let i = 0; i < at.count; i += 1) {
    const along = at.getZ(i) + 0.5,
      lift = along * along * 0.42;
    at.setY(i, lift);
  }
  page.computeVertexNormals();
  return page;
}

// 별 모양으로 찢긴 구멍과, 바깥으로 젖혀진 세모 종이들
function tornHole(): { hole: THREE.BufferGeometry; flaps: THREE.BufferGeometry } {
  const teeth = 9;
  const inner: THREE.Vector2[] = [];
  const flaps: number[] = [];
  const point = (i: number, radius: number): [number, number] => {
    const angle = (i / teeth) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };
  // 이마다 깊이와 젖혀진 길이가 조금씩 다르다
  const depthOf = (i: number) => 0.5 + (((i % teeth) * 5) % 3) * 0.05;
  for (let i = 0; i < teeth; i += 1) {
    const next = i + 1,
      middle = i + 0.5;
    const depth = depthOf(i),
      nextDepth = depthOf(next),
      reach = 0.74 + ((i * 7) % 4) * 0.05;
    const [x, z] = point(i, depth),
      [nextX, nextZ] = point(next, nextDepth),
      [tipX, tipZ] = point(middle, reach);
    const corner = new THREE.Vector2(x, -z);
    inner.push(corner);
    flaps.push(x, 0.02, z, tipX, 0.3, tipZ, nextX, 0.02, nextZ);
  }
  const outline = new THREE.Shape(inner),
    hole = new THREE.ShapeGeometry(outline);
  hole.rotateX(FLAT);
  const around = new THREE.BufferGeometry();
  const attribute = new THREE.Float32BufferAttribute(flaps, 3);
  around.setAttribute("position", attribute);
  around.computeVertexNormals();
  return { hole, flaps: around };
}

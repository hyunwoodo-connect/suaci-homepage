import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 튀는 조각: 밟을 때의 솜, 가운데의 별조각, 바람에 날리는 잎. 한 묶음으로 그린다

const COUNT = 120;
const LEAVES = ["#ffb347", "#ff8a5c", "#caf15e", "#ffe08a"];

interface Bit {
  at: THREE.Vector3;
  by: THREE.Vector3;
  life: number;
  size: number;
  fall: number;
}

/** 조각 묶음 */
export class Bits {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly bits: Bit[] = [];
  private next = 0;
  private readonly spot = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    const shape = new THREE.IcosahedronGeometry(0.05, 0),
      paint = new THREE.MeshBasicMaterial();
    this.mesh = new THREE.InstancedMesh(shape, paint, COUNT);
    this.mesh.frustumCulled = false;
    this.color.set("#ffffff");
    for (let i = 0; i < COUNT; i += 1) {
      const at = new THREE.Vector3(),
        by = new THREE.Vector3();
      this.bits.push({ at, by, life: 0, size: 0, fall: 0 });
      this.mesh.setColorAt(i, this.color);
    }
    this.update(0);
  }

  /** (x, y, z)에서 count 개가 사방으로 튄다 */
  burst(
    at: readonly [number, number, number],
    count: number,
    colors: readonly string[],
    power = 2,
  ) {
    const fewer = count / 3,
      many = REDUCED_MOTION ? Math.ceil(fewer) : count;
    for (let i = 0; i < many; i += 1) {
      const angle = Math.random() * Math.PI * 2,
        speed = power * (0.5 + Math.random() * 0.6),
        rise = Math.sin(angle),
        up = Math.abs(rise) * speed * 0.8;
      this.put(
        at,
        [Math.cos(angle) * speed, up, 0.4 + Math.random()],
        colors[i % colors.length],
        6,
      );
    }
  }

  /** 바람에 날려 가는 잎 하나 */
  blow(y: number, wind: number) {
    const from = -Math.sign(wind) * 2.6,
      high = y + Math.random() * 7 - 2.5,
      speed = wind * 9;
    const leaf = LEAVES[this.next % LEAVES.length];
    this.put([from, high, 1.2], [speed, 0.3, 0], leaf, 0.3, 2.2);
  }

  update(dt: number) {
    for (const [i, bit] of this.bits.entries()) {
      const left = bit.life - dt;
      bit.life = Math.max(0, left);
      bit.by.y -= bit.fall * dt;
      bit.at.addScaledVector(bit.by, dt);
      const fade = bit.life * 2.4,
        grown = Math.min(1, fade) * bit.size,
        size = Math.max(0.0001, grown);
      this.spot.position.copy(bit.at);
      const roll = bit.life * 6,
        yaw = bit.life * 4;
      this.spot.rotation.set(roll, yaw, 0);
      // 바람에 날리는 잎은 납작하다
      const thin = bit.fall < 1 ? 0.3 : 1;
      const tall = size * thin;
      this.spot.scale.set(size, tall, size);
      this.spot.updateMatrix();
      this.mesh.setMatrixAt(i, this.spot.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private put(
    at: readonly [number, number, number],
    by: readonly [number, number, number],
    color: string,
    fall: number,
    big = 1,
  ) {
    const i = this.next,
      bit = this.bits[i];
    this.next = (i + 1) % COUNT;
    bit.at.set(...at);
    bit.by.set(...by);
    bit.life = 0.6 + Math.random() * 0.4;
    const grown = 0.8 + Math.random() * 0.9;
    bit.size = grown * big;
    bit.fall = fall;
    this.color.set(color);
    this.mesh.setColorAt(i, this.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

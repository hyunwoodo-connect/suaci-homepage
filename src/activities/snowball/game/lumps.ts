import * as THREE from "three";

// 떨어지는 덩이: 박을 때 떨어져 나가는 눈 조각과, 해가 난 뒤 눈밭에 옅게 남는 작은 물 자국. 땅에 닿으면 납작해졌다 사라진다

const COUNT = 48,
  FALL = 7,
  /** 땅에 남아 있는 시간(초) */
  REST = 0.55;

interface Lump {
  at: THREE.Vector3;
  by: THREE.Vector3;
  size: number;
  /** 땅에 닿은 뒤 남은 시간 */
  left: number;
  isWater: boolean;
}

/** 덩이들 */
export class Lumps {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly lumps: Lump[] = [];
  private next = 0;
  private readonly tint = new THREE.Color();
  private readonly spot = new THREE.Object3D();

  constructor() {
    const shape = new THREE.IcosahedronGeometry(1, 2),
      paint = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    this.mesh = new THREE.InstancedMesh(shape, paint, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < COUNT; i += 1) {
      const at = new THREE.Vector3(),
        by = new THREE.Vector3();
      this.lumps.push({ at, by, size: 0, left: 0, isWater: false });
      this.mesh.setColorAt(i, this.tint);
    }
    this.clear();
  }

  clear() {
    for (const one of this.lumps) one.size = 0;
    this.update(0);
  }

  /** 눈 조각이 (x, z)에서 사방으로 떨어져 나간다 */
  chip(x: number, y: number, z: number, count: number, r: number) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random(),
        speed = 1.2 + Math.random() * 1.4,
        vx = Math.cos(angle) * speed,
        vz = Math.sin(angle) * speed,
        up = 1.6 + Math.random() * 1.4,
        size = r * (0.13 + Math.random() * 0.12);
      this.put([x, y, z], [vx, up, vz], size, false);
    }
  }

  /** (x, z) 바닥에 작은 물 자국 하나 */
  drip(x: number, z: number, size: number) {
    this.put([x, 0, z], [0, 0, 0], size, true);
  }

  update(dt: number) {
    for (const [i, one] of this.lumps.entries()) {
      const { at, by, size, isWater } = one,
        floor = size * 0.5;
      if (size > 0 && at.y > floor) {
        by.y -= FALL * dt;
        at.addScaledVector(by, dt);
      } else if (size > 0) {
        at.y = floor * 0.4;
        one.left -= dt;
        if (one.left <= 0) one.size = 0;
      }
      const isDown = at.y <= floor,
        share = one.left / REST,
        fresh = share * 2,
        fading = Math.min(1, fresh),
        left = one.size * fading,
        shown = Math.max(0.0001, left),
        // 물은 떨어질 때 길쭉하고 닿으면 퍼진다
        wide = isDown && isWater ? shown * 1.9 : shown,
        tall = isDown ? shown * 0.35 : shown * (isWater ? 1.5 : 1);
      this.spot.position.copy(at);
      this.spot.scale.set(wide, tall, wide);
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
    size: number,
    isWater: boolean,
  ) {
    const i = this.next,
      one = this.lumps[i];
    this.next = (i + 1) % COUNT;
    one.at.fromArray(at);
    one.by.fromArray(by);
    one.size = size;
    one.left = REST;
    one.isWater = isWater;
    const color = isWater ? "#c4def5" : "#f4f8ff";
    this.tint.set(color);
    this.mesh.setColorAt(i, this.tint);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

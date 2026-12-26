import * as THREE from "three";

// 튀는 종이 조각: 골이 들어가면 통에서 솟고, 날아가는 뭉치 뒤에 꼬리로 남는다. 한 번에 그린다(InstancedMesh)

const COUNT = 160;
const GRAVITY = 5.5;

interface Bit {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  spin: number;
  turn: number;
  size: number;
  left: number;
  life: number;
  /** 떨어지는 정도(꼬리는 떠 있다) */
  weight: number;
}

/** 한 번 터뜨리기 */
export interface Burst {
  count: number;
  colors: readonly string[];
  /** 퍼지는 빠르기와 솟는 빠르기(m/s) */
  spread: number;
  rise: number;
  size: number;
}

/** 종이 조각들 */
export class Sparks {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly pool: Bit[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly paint = new THREE.Color();
  /** 다음 조각이 들어갈 자리(꽉 차면 가장 오래된 것부터 갈아 끼운다) */
  private cursor = 0;

  constructor() {
    const geometry = new THREE.PlaneGeometry(1, 0.7),
      material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(geometry, material, COUNT);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < COUNT; i += 1) {
      const bit: Bit = {
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        spin: 0,
        turn: 0,
        size: 0,
        left: 0,
        life: 1,
        weight: 1,
      };
      this.pool.push(bit);
      this.mesh.setColorAt(i, this.paint);
    }
    this.update(0);
  }

  /** at 에서 사방으로 터뜨린다 */
  burst(at: THREE.Vector3, { count, colors, spread, rise, size }: Burst) {
    for (let i = 0; i < count; i += 1) {
      const turn = Math.random() * Math.PI * 2,
        out = (0.35 + Math.random() * 0.65) * spread,
        up = (0.5 + Math.random() * 0.5) * rise;
      const color = colors[i % colors.length],
        bit = this.take(color);
      bit.at.copy(at);
      const east = Math.cos(turn) * out,
        south = Math.sin(turn) * out;
      bit.speed.set(east, up, south);
      bit.size = size * (0.6 + Math.random() * 0.7);
      bit.life = 0.7 + Math.random() * 0.5;
      bit.left = bit.life;
      bit.weight = 1;
    }
  }

  /** 날아가는 뭉치 뒤의 꼬리 한 점 */
  trail(at: THREE.Vector3, color: string, size: number) {
    const bit = this.take(color);
    bit.at.copy(at);
    bit.speed.set(0, 0.1, 0);
    bit.size = size;
    bit.life = 0.32;
    bit.left = bit.life;
    bit.weight = 0;
  }

  /** 모두 거둔다 */
  clear() {
    for (const bit of this.pool) bit.left = 0;
  }

  update(dt: number) {
    const { dummy, mesh } = this;
    this.pool.forEach((bit, i) => {
      if (bit.left > 0) {
        bit.left -= dt;
        bit.speed.y -= GRAVITY * bit.weight * dt;
        bit.at.addScaledVector(bit.speed, dt);
        bit.turn += bit.spin * dt;
      }
      const alive = Math.max(0, bit.left) / bit.life,
        fresh = alive * 2.5,
        size = bit.size * Math.min(1, fresh);
      dummy.position.copy(bit.at);
      const roll = bit.turn * 0.7,
        yaw = bit.turn * 1.3;
      dummy.rotation.set(bit.turn, roll, yaw);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private take(color: string): Bit {
    const at = this.cursor;
    this.cursor = (at + 1) % COUNT;
    this.paint.set(color);
    this.mesh.setColorAt(at, this.paint);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    const bit = this.pool[at];
    bit.spin = (Math.random() - 0.5) * 16;
    bit.turn = Math.random() * 6;
    return bit;
  }
}

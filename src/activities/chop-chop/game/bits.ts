import * as THREE from "three";

// 튀는 조각들: 나무 부스러기·물방울(빛을 받는 작은 덩이)과 불티·반짝이(스스로 빛나는 점). 미리 만들어 둔 자리를 돌려 쓴다

/** 한 번 터뜨릴 때 */
export interface Burst {
  count: number;
  color: string;
  /** 퍼지는 빠르기(m/초)·위로 솟는 빠르기(m/초)·크기(m)·사는 시간(초) */
  speed: number;
  rise: number;
  size: number;
  life: number;
  /** 스스로 빛나나(불티·반짝이) — 중력을 덜 받는다 */
  isGlow?: boolean;
  /** 한쪽으로 쏠려 튄다(-1 왼쪽·1 오른쪽) */
  lean?: number;
}

const ROOM = 150,
  ROOM_3 = ROOM * 3;
const GRAVITY = 7.5;

/** 조각 한 무리(덩이 또는 빛) */
class Flock {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly at = new Float32Array(ROOM_3);
  private readonly speed = new Float32Array(ROOM_3);
  private readonly age = new Float32Array(ROOM);
  private readonly life = new Float32Array(ROOM).fill(0);
  private readonly size = new Float32Array(ROOM);
  private next = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor(
    geometry: THREE.BufferGeometry,
    private readonly isGlow: boolean,
  ) {
    const material = new THREE.MeshBasicMaterial({
      transparent: isGlow,
      depthWrite: !isGlow,
      blending: isGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: false,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, ROOM);
    this.mesh.frustumCulled = false;
    this.mesh.count = ROOM;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < ROOM; i += 1) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.tint);
    }
  }

  emit(from: THREE.Vector3, burst: Burst) {
    this.tint.set(burst.color);
    const lean = burst.lean ?? 0;
    for (let n = 0; n < burst.count; n += 1) {
      const i = this.next,
        k = i * 3;
      this.next = (this.next + 1) % ROOM;
      const angle = Math.random() * Math.PI * 2,
        push = burst.speed * (0.35 + Math.random() * 0.65);
      this.at[k] = from.x;
      this.at[k + 1] = from.y;
      this.at[k + 2] = from.z;
      this.speed[k] = Math.cos(angle) * push + lean * burst.speed * 0.7;
      this.speed[k + 1] = burst.rise * (0.5 + Math.random() * 0.7);
      this.speed[k + 2] = Math.sin(angle) * push * 0.6 + 0.3;
      this.age[i] = 0;
      this.life[i] = burst.life * (0.6 + Math.random() * 0.4);
      this.size[i] = burst.size * (0.6 + Math.random() * 0.8);
      this.mesh.setColorAt(i, this.tint);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    const { at, speed, age, life, size, dummy } = this;
    const pull = this.isGlow ? GRAVITY * 0.12 : GRAVITY;
    for (let i = 0; i < ROOM; i += 1) {
      if (life[i] <= 0) continue;
      const k = i * 3;
      age[i] += dt;
      const isOver = age[i] >= life[i];
      speed[k + 1] -= pull * dt;
      at[k] += speed[k] * dt;
      at[k + 1] += speed[k + 1] * dt;
      at[k + 2] += speed[k + 2] * dt;
      // 덩이는 땅에서 한 번 튀고 멎는다
      if (!this.isGlow && at[k + 1] < 0.02) {
        at[k + 1] = 0.02;
        speed[k + 1] *= -0.3;
        speed[k] *= 0.5;
        speed[k + 2] *= 0.5;
      }
      const left = 1 - age[i] / life[i],
        quick = left * 2.5,
        fade = Math.min(1, quick),
        scale = isOver ? 0 : size[i] * fade,
        spin = age[i] * 9,
        roll = age[i] * 7;
      if (isOver) life[i] = 0;
      dummy.position.fromArray(at, k);
      dummy.rotation.set(spin, roll, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/** 튀는 조각들 */
export class Bits {
  readonly root = new THREE.Group();
  private readonly chips: Flock;
  private readonly glows: Flock;

  constructor() {
    const chip = new THREE.BoxGeometry(1, 0.45, 0.7),
      dot = new THREE.OctahedronGeometry(0.6, 0);
    this.chips = new Flock(chip, false);
    this.glows = new Flock(dot, true);
    this.root.add(this.chips.mesh, this.glows.mesh);
  }

  /** from 에서 터뜨린다 */
  burst(from: THREE.Vector3, burst: Burst) {
    const flock = burst.isGlow ? this.glows : this.chips;
    flock.emit(from, burst);
  }

  update(dt: number) {
    this.chips.update(dt);
    this.glows.update(dt);
  }

  dispose() {
    this.chips.dispose();
    this.glows.dispose();
    this.root.removeFromParent();
  }
}

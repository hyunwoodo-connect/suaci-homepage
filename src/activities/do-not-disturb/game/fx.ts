import * as THREE from "three";

import { PLANE_Z } from "./stage";

// 터지는 것들: 튀는 조각(한 번에 그리는 작은 네모들), 번지는 고리, 그은 방향으로 스치는 빛줄기

/** 조각·고리·빛줄기의 수 */
const SHARDS = 140,
  RINGS = 6,
  STREAKS = 6;
/** 조각이 떨어지는 빠르기(m/s²) */
const SHARD_GRAVITY = 5.5;
/** 고리와 빛줄기가 남아 있는 시간(초) */
const RING_SECONDS = 0.3,
  STREAK_SECONDS = 0.16;

/** 한 번 터뜨리기 */
export interface Burst {
  x: number;
  y: number;
  colors: readonly string[];
  count: number;
  /** 퍼지는 빠르기(m/s)와, 그은 방향으로 쏠리는 만큼 */
  speed: number;
  dx: number;
  dy: number;
}

/** 조각 하나의 상태 여덟 칸(x·y·vx·vy·남은 시간·수명·돌림·크기) */
const STATE_SIZE = SHARDS * 8;
/** 판 바로 앞에 겹겹이: 고리·빛줄기·조각 */
const RING_Z = PLANE_Z + 0.02,
  STREAK_Z = PLANE_Z + 0.03,
  SHARD_Z = PLANE_Z + 0.05;

/** 터지는 것들 */
export class Fx {
  readonly root = new THREE.Group();
  private readonly shards: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly state = new Float32Array(STATE_SIZE);
  private nextShard = 0;
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly streaks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private nextRing = 0;
  private nextStreak = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor() {
    const chip = new THREE.PlaneGeometry(0.05, 0.05);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.shards = new THREE.InstancedMesh(chip, material, SHARDS);
    this.shards.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SHARDS; i += 1) {
      this.shards.setMatrixAt(i, this.dummy.matrix);
      this.shards.setColorAt(i, this.tint);
    }
    this.root.add(this.shards);
    const hoop = new THREE.RingGeometry(0.2, 0.235, 40),
      line = new THREE.PlaneGeometry(1, 0.035);
    for (let i = 0; i < RINGS; i += 1) {
      const ring = this.createFlash(hoop);
      this.rings.push(ring);
    }
    for (let i = 0; i < STREAKS; i += 1) {
      const streak = this.createFlash(line);
      this.streaks.push(streak);
    }
  }

  /** 조각을 터뜨린다 */
  burst({ x, y, colors, count, speed, dx, dy }: Burst) {
    for (let i = 0; i < count; i += 1) {
      const at = this.nextShard,
        base = at * 8;
      this.nextShard = (this.nextShard + 1) % SHARDS;
      const angle = Math.random() * Math.PI * 2,
        fast = speed * (0.35 + Math.random() * 0.65);
      const life = 0.4 + Math.random() * 0.35;
      this.state[base] = x;
      this.state[base + 1] = y;
      this.state[base + 2] = Math.cos(angle) * fast + dx * speed * 0.7;
      this.state[base + 3] = Math.sin(angle) * fast + dy * speed * 0.7 + 0.8;
      this.state[base + 4] = life;
      this.state[base + 5] = life;
      this.state[base + 6] = Math.random() * 6;
      this.state[base + 7] = 0.7 + Math.random() * 1.1;
      const color = colors[i % colors.length];
      this.tint.set(color);
      this.shards.setColorAt(at, this.tint);
    }
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }

  /** 그 자리에서 고리가 번진다(size: 크기의 배) */
  ring(x: number, y: number, color: string, size = 1) {
    const ring = this.rings[this.nextRing];
    this.nextRing = (this.nextRing + 1) % RINGS;
    ring.position.set(x, y, RING_Z);
    ring.material.color.set(color);
    ring.userData.left = RING_SECONDS;
    ring.userData.size = size;
    ring.visible = true;
  }

  /** 그 자리를 (dx, dy) 방향으로 빛줄기가 스친다 */
  streak(x: number, y: number, dx: number, dy: number) {
    const streak = this.streaks[this.nextStreak];
    this.nextStreak = (this.nextStreak + 1) % STREAKS;
    streak.position.set(x, y, STREAK_Z);
    streak.rotation.z = Math.atan2(dy, dx);
    streak.material.color.set("#ffffff");
    streak.userData.left = STREAK_SECONDS;
    streak.visible = true;
  }

  /** 한 프레임 */
  update(dt: number) {
    const { state, dummy } = this;
    for (let i = 0; i < SHARDS; i += 1) {
      const base = i * 8;
      if (state[base + 4] <= 0) continue;
      state[base + 4] -= dt;
      state[base + 3] -= SHARD_GRAVITY * dt;
      state[base] += state[base + 2] * dt;
      state[base + 1] += state[base + 3] * dt;
      state[base + 6] += dt * 9;
      const life = state[base + 4],
        left = life > 0 ? life / state[base + 5] : 0;
      const x = state[base],
        y = state[base + 1],
        turn = state[base + 6],
        size = left * state[base + 7];
      const pitch = turn * 0.7,
        roll = turn * 1.3;
      dummy.position.set(x, y, SHARD_Z);
      dummy.rotation.set(turn, pitch, roll);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.shards.setMatrixAt(i, dummy.matrix);
    }
    this.shards.instanceMatrix.needsUpdate = true;
    for (const ring of this.rings) {
      const spent = this.spend(ring, dt, RING_SECONDS);
      const grown = (0.6 + spent * 1.5) * (ring.userData.size as number);
      ring.scale.setScalar(grown);
    }
    for (const streak of this.streaks) {
      const spent = this.spend(streak, dt, STREAK_SECONDS);
      const long = 0.5 + spent * 1.6,
        thin = 1 - spent;
      streak.scale.set(long, thin, 1);
    }
  }

  /** 모두 지운다 */
  clear() {
    for (let i = 0; i < SHARDS; i += 1) this.state[i * 8 + 4] = 0;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SHARDS; i += 1) this.shards.setMatrixAt(i, this.dummy.matrix);
    this.shards.instanceMatrix.needsUpdate = true;
    for (const flash of [...this.rings, ...this.streaks]) flash.visible = false;
  }

  /** 치운다 */
  dispose() {
    this.shards.geometry.dispose();
    this.shards.material.dispose();
    this.rings[0].geometry.dispose();
    this.streaks[0].geometry.dispose();
    for (const flash of [...this.rings, ...this.streaks]) flash.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private createFlash<G extends THREE.BufferGeometry>(geometry: G) {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.renderOrder = 18;
    mesh.userData.left = 0;
    mesh.userData.size = 1;
    this.root.add(mesh);
    return mesh;
  }

  // 남은 시간을 줄이고 얼마나 지났는지(0..1) 돌려준다. 다 지나면 숨긴다
  private spend(
    flash: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>,
    dt: number,
    seconds: number,
  ) {
    if (!flash.visible) return 0;
    const left = (flash.userData.left as number) - dt;
    flash.userData.left = left;
    if (left <= 0) flash.visible = false;
    const spent = 1 - Math.max(0, left) / seconds;
    flash.material.opacity = 1 - spent;
    return spent;
  }
}

import * as THREE from "three";

import { CONFETTI, DUST, GREASE, LABEL } from "./palette";

// 튀는 것들: 통에 쏙 들어갈 때의 색종이와 통이 뱉을 때의 먼지. 조각 하나하나를 한 덩이(InstancedMesh)로 그린다

const MAX = 160;
const GRAVITY = 7.5;

/** 한 번 터뜨릴 때 */
export interface Burst {
  at: THREE.Vector3;
  colors: readonly number[];
  count: number;
  /** 튀는 세기(m/초) */
  power: number;
  /** 위로 쏠리는 정도(0..1) — 통 입구에서는 위로, 먼지는 사방으로 */
  lift: number;
  /** 조각의 크기(m) */
  size: number;
}

/** 자주 쓰는 터짐: 라벨 조각 · 쓰다듬는 털 · 통이 뱉는 먼지 · 택배가 떨어진 먼지 · 마지막의 큰 색종이 */
export type Puff = "label" | "fur" | "spit" | "thud" | "win";

/** 터짐마다의 색·수·세기 */
const PUFFS: Readonly<Record<Puff, Omit<Burst, "at">>> = {
  label: { colors: [LABEL, 0xffffff], count: 7, power: 1.6, lift: 0.6, size: 0.05 },
  fur: { colors: [GREASE, 0xffffff], count: 5, power: 1.3, lift: 0.9, size: 0.045 },
  spit: { colors: [DUST, 0xffffff], count: 9, power: 1.7, lift: 0.5, size: 0.06 },
  thud: { colors: [DUST, 0xffffff], count: 12, power: 1.8, lift: 0.4, size: 0.07 },
  win: { colors: CONFETTI, count: 70, power: 4.2, lift: 0.8, size: 0.09 },
};

/** 조각마다 셋(자리·빠르기)과 넷(목숨)씩 적어 둘 칸 */
const TRIPLES = MAX * 3,
  QUADS = MAX * 4;

/** 튀는 조각들 */
export class Fx {
  readonly root: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly spots = new Float32Array(TRIPLES);
  private readonly speeds = new Float32Array(TRIPLES);
  /** 조각마다: 남은 시간, 처음 시간, 크기, 도는 빠르기 */
  private readonly lives = new Float32Array(QUADS);
  private next = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3(0.5, 0.7, 0.3).normalize();
  private readonly spot = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor() {
    const geometry = new THREE.BoxGeometry(1, 1, 0.25),
      material = new THREE.MeshBasicMaterial();
    this.root = new THREE.InstancedMesh(geometry, material, MAX);
    this.root.frustumCulled = false;
    const hidden = this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i += 1) {
      this.root.setMatrixAt(i, hidden);
      this.root.setColorAt(i, this.color);
    }
  }

  /** 자주 쓰는 터짐을 그 자리에서 */
  puff(kind: Puff, at: THREE.Vector3) {
    this.burst({ at, ...PUFFS[kind] });
  }

  /** 터뜨린다 */
  burst({ at, colors, count, power, lift, size }: Burst) {
    for (let n = 0; n < count; n += 1) {
      const i = this.next;
      this.next = (i + 1) % MAX;
      const around = Math.random() * Math.PI * 2,
        out = (0.35 + Math.random() * 0.65) * power,
        up = (0.4 + Math.random() * 0.6) * power * lift;
      const s = i * 3,
        l = i * 4,
        vx = Math.cos(around) * out,
        vy = up + Math.sin(around) * out * (1 - lift);
      this.spots.set([at.x, at.y, at.z], s);
      this.speeds.set([vx, vy, 0.4], s);
      const life = 0.45 + Math.random() * 0.45,
        big = size * (0.6 + Math.random() * 0.8),
        spin = (Math.random() - 0.5) * 22;
      this.lives.set([life, life, big, spin], l);
      const any = Math.random() * colors.length,
        pick = Math.floor(any);
      this.color.setHex(colors[pick]);
      this.root.setColorAt(i, this.color);
    }
    if (this.root.instanceColor) this.root.instanceColor.needsUpdate = true;
  }

  /** 떠 있는 것을 모두 거둔다 */
  clear() {
    this.lives.fill(0);
    const hidden = this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i += 1) this.root.setMatrixAt(i, hidden);
    this.root.instanceMatrix.needsUpdate = true;
  }

  /** 한 프레임 */
  update(dt: number) {
    const { spots, speeds, lives } = this;
    for (let i = 0; i < MAX; i += 1) {
      const l = i * 4;
      if (lives[l] <= 0) continue;
      lives[l] -= dt;
      const s = i * 3;
      speeds[s + 1] -= GRAVITY * dt;
      spots[s] += speeds[s] * dt;
      spots[s + 1] += speeds[s + 1] * dt;
      spots[s + 2] += speeds[s + 2] * dt;
      const left = Math.max(0, lives[l]) / lives[l + 1],
        // 끝에서만 줄어든다 — 내내 줄면 터진 순간이 작아 보인다
        soon = left * 3,
        fade = Math.min(1, soon),
        size = lives[l + 2] * fade,
        y = spots[s + 1],
        z = spots[s + 2],
        turned = lives[l + 3] * left;
      this.spot.set(spots[s], y, z);
      this.turn.setFromAxisAngle(this.axis, turned);
      this.scale.setScalar(size);
      this.matrix.compose(this.spot, this.turn, this.scale);
      this.root.setMatrixAt(i, this.matrix);
    }
    this.root.instanceMatrix.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.root.geometry.dispose();
    this.root.material.dispose();
    this.root.dispose();
  }
}

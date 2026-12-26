import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { portion, wave } from "./motion";
import * as C from "./palette";

// 흩날리는 것: 먼지·공 조각·깃털(한 묶음), 바람에 나는 꽃잎(한 묶음), 폭주할 때의 바람 줄(한 묶음)

const ROOM = 150,
  PETALS = REDUCED_MOTION ? 24 : 70,
  STREAKS = 26;
const GRAVITY = 9;
/** 세운 판을 바닥에 눕히는 각 */
const FLAT = -Math.PI / 2;

/** 한 번 흩뿌리는 모양 */
export interface Burst {
  count: number;
  colors: readonly string[];
  size: number;
  /** 옆으로 퍼지는 빠르기·솟는 빠르기(m/초) */
  spread: number;
  rise: number;
  seconds: number;
  /** 떨어지는 정도(0 이면 먼지처럼 떠 있다) */
  weight: number;
  /** 앞으로 같이 가는 빠르기(m/초) */
  forward?: number;
}

interface Bit {
  at: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  age: number;
  life: number;
  weight: number;
  color: THREE.Color;
}

const spot = new THREE.Object3D(),
  WHITE = new THREE.Color(C.WHITE);

/** 흩날리는 것 모두 */
export class Bits {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly petals: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private readonly petalSeeds: THREE.Vector4[] = [];
  private cursor = 0;
  private time = 0;
  private rush = 0;

  constructor() {
    const puff = new THREE.IcosahedronGeometry(1, 1),
      dull = new THREE.MeshLambertMaterial({ emissive: "#ffffff", emissiveIntensity: 0.12 });
    this.mesh = new THREE.InstancedMesh(puff, dull, ROOM);
    const petal = new THREE.CircleGeometry(0.07, 9),
      pink = new THREE.MeshBasicMaterial({ color: "#ff9fc3", side: THREE.DoubleSide });
    petal.scale(1, 0.62, 1);
    this.petals = new THREE.InstancedMesh(petal, pink, PETALS);
    const streak = new THREE.PlaneGeometry(0.06, 6),
      wind = new THREE.MeshBasicMaterial({
        color: C.WHITE,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    streak.rotateX(FLAT);
    this.streaks = new THREE.InstancedMesh(streak, wind, STREAKS);
    for (const mesh of [this.mesh, this.petals, this.streaks]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    for (let i = 0; i < ROOM; i += 1) {
      const bit = blankBit();
      this.bits.push(bit);
      this.mesh.setColorAt(i, WHITE);
    }
    for (let i = 0; i < PETALS; i += 1) {
      const [x, y, z, phase] = [0, 1, 2, 3].map(() => Math.random());
      const seed = new THREE.Vector4(x, y, z, phase);
      this.petalSeeds.push(seed);
    }
  }

  /** 그 자리에서 흩뿌린다 */
  burst(x: number, y: number, z: number, burst: Burst) {
    const { colors, spread, rise, forward = 0 } = burst;
    for (let i = 0; i < burst.count; i += 1) {
      const bit = this.bits[this.cursor];
      const angle = Math.random() * Math.PI * 2,
        push = spread * (0.4 + Math.random() * 0.6);
      bit.at.set(x, y, z);
      const vx = Math.cos(angle) * push,
        vy = rise * (0.5 + Math.random() * 0.7),
        vz = Math.sin(angle) * push - forward;
      bit.v.set(vx, vy, vz);
      bit.size = burst.size * (0.6 + Math.random() * 0.7);
      bit.life = burst.seconds * (0.7 + Math.random() * 0.5);
      bit.weight = burst.weight;
      bit.age = 0;
      const color = colors[i % colors.length];
      bit.color.set(color);
      this.cursor = (this.cursor + 1) % ROOM;
    }
  }

  /** s: 사람의 자리, speed: 빠르기(m/초), wind: 바람 줄의 세기(0..1 — 폭주는 1, 이어 주워 빨라지면 그 사이) */
  update(s: number, speed: number, wind: number, dt: number) {
    this.time += dt;
    this.moveBits(dt);
    this.movePetals(s);
    const wanted = REDUCED_MOTION ? 0 : wind;
    this.rush += (wanted - this.rush) * portion(dt, 6);
    this.moveStreaks(s, speed, dt);
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.mesh, this.petals, this.streaks]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 살아 있는 것만 앞에서부터 채워 그린다
  private moveBits(dt: number) {
    const { mesh } = this;
    let live = 0;
    for (const bit of this.bits) {
      bit.age += dt;
      const left = 1 - bit.age / bit.life;
      if (left <= 0) continue;
      bit.v.y -= GRAVITY * bit.weight * dt;
      bit.at.addScaledVector(bit.v, dt);
      const floor = bit.size * 0.6;
      if (bit.at.y < floor && bit.v.y < 0) {
        bit.at.y = floor;
        bit.v.y *= -0.55;
      }
      // 먼지는 부풀다 사라지고, 조각은 작아진다
      const fading = portion(left, 2.4),
        puffed = bit.weight < 0.3 ? (1.6 - left * 0.8) * fading : left;
      const size = bit.size * puffed;
      spot.scale.setScalar(size);
      spot.position.copy(bit.at);
      spot.rotation.set(0, 0, 0);
      spot.updateMatrix();
      mesh.setMatrixAt(live, spot.matrix);
      mesh.setColorAt(live, bit.color);
      live += 1;
    }
    mesh.count = live;
    mesh.visible = live > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // 꽃잎은 사람 둘레의 네모(14×5×26m) 안을 끝없이 돈다
  private movePetals(s: number) {
    const { time } = this;
    this.petalSeeds.forEach((seed, i) => {
      const phase = seed.w * 6.28;
      const blown = seed.x * 14 + time * 0.7,
        fallen = seed.y * 5 + time * (0.45 + seed.w * 0.4),
        passed = seed.z * 26 + s;
      const x = wrap(blown, 14) - 7 + wave(time, 1.6, phase) * 0.5,
        y = 5 - wrap(fallen, 5),
        z = wrap(passed, 26) - 24 - s;
      const pitch = time * 2 + phase,
        yaw = time * 1.3 + phase;
      spot.position.set(x, y, z);
      spot.rotation.set(pitch, yaw, phase);
      spot.scale.setScalar(1);
      spot.updateMatrix();
      this.petals.setMatrixAt(i, spot.matrix);
    });
    this.petals.instanceMatrix.needsUpdate = true;
  }

  private moveStreaks(s: number, speed: number, dt: number) {
    const material = this.streaks.material as THREE.MeshBasicMaterial;
    material.opacity = this.rush * 0.85;
    this.streaks.visible = this.rush > 0.02;
    if (!this.streaks.visible) return;
    this.streakRun += speed * dt * 1.6;
    for (let i = 0; i < STREAKS; i += 1) {
      const angle = i * 2.399,
        reach = 2 + (i % 5) * 0.5;
      const passed = i * 3.7 + this.streakRun,
        z = wrap(passed, 30) - 24 - s;
      const x = Math.cos(angle) * reach,
        height = 1.7 + Math.sin(angle) * reach * 0.8,
        y = Math.max(0.15, height);
      spot.position.set(x, y, z);
      spot.rotation.set(0, 0, angle);
      spot.scale.setScalar(1);
      spot.updateMatrix();
      this.streaks.setMatrixAt(i, spot.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  private streakRun = 0;
}

/* ─── 내부 ─────────────────────────── */

function blankBit(): Bit {
  return {
    at: new THREE.Vector3(),
    v: new THREE.Vector3(),
    size: 0,
    age: 1,
    life: 0.1,
    weight: 1,
    color: new THREE.Color(),
  };
}

function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

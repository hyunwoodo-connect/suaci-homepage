import * as THREE from "three";

import { swing, wrap } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { hash } from "./motion";

// 흩날리는 것: 종잇조각·반짝이·꽃가루(납작한 조각 한 묶음), 구름 김·물보라(둥근 알 한 묶음), 빠를 때의 바람 줄(한 묶음)

const FLAKES = 150,
  PUFFS = 70,
  STREAKS = REDUCED_MOTION ? 0 : 22;
const GRAVITY = 9;

/** 한 번 흩뿌리는 모양 */
export interface Burst {
  /** 납작한 조각인가 둥근 알인가 */
  kind: "flake" | "puff";
  count: number;
  colors: readonly string[];
  size: number;
  /** 사방으로 퍼지는 빠르기·위로 솟는 빠르기(m/초) */
  spread: number;
  rise: number;
  seconds: number;
  /** 떨어지는 정도(0 이면 떠 있다) */
  weight: number;
  /** 길을 따라 같이 가는 빠르기(m/초) */
  along?: number;
}

interface Bit {
  at: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  age: number;
  life: number;
  weight: number;
  spin: number;
  color: THREE.Color;
}

const spot = new THREE.Object3D();

/** 흩날리는 것 모두 */
export class Bits {
  readonly root = new THREE.Group();
  private readonly flakes: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  private readonly pools: Record<Burst["kind"], Bit[]>;
  private readonly cursors: Record<Burst["kind"], number> = { flake: 0, puff: 0 };
  private rush = 0;
  private run = 0;

  constructor() {
    const scrap = new THREE.PlaneGeometry(1, 0.72),
      flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.flakes = new THREE.InstancedMesh(scrap, flat, FLAKES);
    const ball = new THREE.IcosahedronGeometry(1, 1),
      soft = new THREE.MeshLambertMaterial({ emissive: "#ffffff", emissiveIntensity: 0.4, transparent: true, opacity: 0.86 }); // prettier-ignore
    this.puffs = new THREE.InstancedMesh(ball, soft, PUFFS);
    const line = new THREE.PlaneGeometry(1, 0.035),
      wind = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); // prettier-ignore
    const streakRoom = Math.max(1, STREAKS);
    this.streaks = new THREE.InstancedMesh(line, wind, streakRoom);
    this.pools = { flake: blankBits(FLAKES), puff: blankBits(PUFFS) };
    const white = new THREE.Color("#ffffff");
    for (let i = 0; i < FLAKES; i += 1) this.flakes.setColorAt(i, white);
    for (let i = 0; i < PUFFS; i += 1) this.puffs.setColorAt(i, white);
    for (const mesh of [this.flakes, this.puffs, this.streaks]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  /** (x, y, z)에서 흩뿌린다 */
  burst(x: number, y: number, z: number, burst: Burst) {
    const pool = this.pools[burst.kind],
      { colors, spread, rise, along = 0 } = burst;
    for (let i = 0; i < burst.count; i += 1) {
      const bit = pool[this.cursors[burst.kind]];
      this.cursors[burst.kind] = (this.cursors[burst.kind] + 1) % pool.length;
      const angle = Math.random() * Math.PI * 2,
        push = spread * (0.35 + Math.random() * 0.65);
      bit.at.set(x, y, z);
      const lift = rise * (0.5 + Math.random() * 0.6),
        vx = Math.cos(angle) * push + along,
        vy = Math.sin(angle) * push * 0.7 + lift,
        vz = (Math.random() - 0.5) * spread * 0.7;
      bit.v.set(vx, vy, vz);
      bit.size = burst.size * (0.6 + Math.random() * 0.7);
      bit.life = burst.seconds * (0.7 + Math.random() * 0.5);
      bit.weight = burst.weight;
      bit.spin = (Math.random() - 0.5) * 16;
      bit.age = 0;
      const color = colors[i % colors.length];
      bit.color.set(color);
    }
  }

  /** 모두 거둔다(새 판) */
  reset() {
    for (const pool of Object.values(this.pools)) for (const bit of pool) bit.age = bit.life;
  }

  /** x: 비행기의 자리, y: 높이, rush: 빠른 정도(0..1), speed: 빠르기(m/초) */
  update(x: number, y: number, rush: number, speed: number, time: number, dt: number) {
    move(this.flakes, this.pools.flake, dt, true);
    move(this.puffs, this.pools.puff, dt, false);
    const quick = dt * 4,
      follow = Math.min(1, quick);
    this.rush += (rush - this.rush) * follow;
    this.run += speed * dt;
    const material = this.streaks.material as THREE.MeshBasicMaterial,
      over = this.rush - 0.35,
      shown = Math.max(0, over) * 1.1;
    material.opacity = shown * 0.5;
    this.streaks.visible = STREAKS > 0 && shown > 0.02;
    if (!this.streaks.visible) return;
    for (let i = 0; i < STREAKS; i += 1) {
      // 비행기 둘레를 뒤로 흘러가는 가는 줄
      const rolls = [3, 5, 7, 9].map((k) => hash(i + k)),
        pace = 1.5 + rolls[3] * 0.8,
        passed = hash(i) * 40 + this.run * pace,
        along = 22 - wrap(passed, 40),
        height = (rolls[0] - 0.5) * 5,
        depth = (rolls[1] - 0.5) * 7 - 1,
        length = 0.8 + rolls[2] * 1.6,
        streakX = x + along,
        streakY = y + height + swing(time, 1, i) * 0.1;
      spot.position.set(streakX, streakY, depth);
      spot.rotation.set(0, 0, 0);
      spot.scale.set(length, 1, 1);
      spot.updateMatrix();
      this.streaks.setMatrixAt(i, spot.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.flakes, this.puffs, this.streaks]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

// 살아 있는 것만 앞에서부터 채워 그린다
function move(mesh: THREE.InstancedMesh, bits: Bit[], dt: number, isFlat: boolean) {
  let live = 0;
  for (const bit of bits) {
    if (bit.age >= bit.life) continue;
    bit.age += dt;
    const left = 1 - bit.age / bit.life;
    if (left <= 0) continue;
    bit.v.y -= GRAVITY * bit.weight * dt;
    // 종잇조각은 공기에 걸려 금세 느려진다
    const slowing = isFlat ? -1.6 : -2.4,
      slowed = slowing * dt,
      drag = Math.exp(slowed);
    bit.v.multiplyScalar(drag);
    bit.at.addScaledVector(bit.v, dt);
    // 종잇조각은 끝에 줄어들고, 김은 부풀다가 줄어든다
    const fadeEnd = isFlat ? left * 3 : left * 2.5,
      shrink = Math.min(1, fadeEnd),
      swell = isFlat ? 1 : 1.5 - left * 0.7,
      size = bit.size * swell * shrink;
    spot.position.copy(bit.at);
    const turn = bit.spin * bit.age;
    const tumble = turn * 0.7,
      twist = turn * 0.4;
    if (isFlat) spot.rotation.set(turn, tumble, twist);
    else spot.rotation.set(0, 0, 0);
    spot.scale.setScalar(size);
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

function blankBits(count: number): Bit[] {
  return Array.from({ length: count }, () => ({
    at: new THREE.Vector3(),
    v: new THREE.Vector3(),
    size: 0,
    age: 1,
    life: 1,
    weight: 1,
    spin: 0,
    color: new THREE.Color(),
  }));
}

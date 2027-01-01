import * as THREE from "three";

import { unit } from "@/lib/game-kit/maths";

import { CONFETTI } from "./palette";
import { scrap } from "./solid";

// 터지는 순간의 효과: 번져 나가는 고리와 튀는 비닐 조각. 깼을 때는 색종이가 쏟아진다.
// 모두 미리 만들어 둔 칸을 돌려쓴다(프레임마다 새로 만들지 않는다)

const RINGS = 20,
  BITS = 200;
/** 고리가 번지는 시간·조각이 나는 시간(초) */
const RING_LIFE = 0.32,
  BIT_LIFE = 0.55;
const GRAVITY = 2.6;

/** 효과 */
export class Fx {
  readonly root = new THREE.Group();
  private readonly rings: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly ringAge = new Float32Array(RINGS).fill(9);
  private readonly ringSize = new Float32Array(RINGS);
  private readonly ringAt = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private nextRing = 0;
  private readonly bitAge = new Float32Array(BITS).fill(9);
  private readonly bitLife = new Float32Array(BITS).fill(1);
  private readonly bitSize = new Float32Array(BITS);
  private readonly bitAt = Array.from({ length: BITS }, () => new THREE.Vector3());
  private readonly bitSpeed = Array.from({ length: BITS }, () => new THREE.Vector3());
  private nextBit = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -Math.PI / 2,
  );
  private readonly spin = new THREE.Quaternion();
  private readonly turn = new THREE.Euler();
  private readonly tone = new THREE.Color();

  constructor() {
    const hoop = new THREE.RingGeometry(0.78, 1, 28);
    const glow = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rings = new THREE.InstancedMesh(hoop, glow, RINGS);
    const flake = new THREE.BoxGeometry(1, 0.25, 0.7);
    const plastic = new THREE.MeshStandardMaterial({ roughness: 0.3 });
    this.bits = new THREE.InstancedMesh(flake, plastic, BITS);
    for (let i = 0; i < BITS; i += 1) this.bits.setColorAt(i, this.tone);
    for (let i = 0; i < RINGS; i += 1) this.rings.setColorAt(i, this.tone);
    this.rings.frustumCulled = false;
    this.bits.frustumCulled = false;
    this.root.add(this.rings, this.bits);
    this.update(0);
  }

  /** 방울 하나가 터졌다. size: 방울의 반지름(m), isCalm: 조각 없이 고리만 */
  pop(at: THREE.Vector3, size: number, color: THREE.Color, isCalm: boolean) {
    const ring = this.nextRing;
    this.nextRing = (ring + 1) % RINGS;
    this.ringAge[ring] = 0;
    this.ringSize[ring] = size;
    this.ringAt[ring].copy(at);
    if (isCalm) return;
    const count = size > 0.07 ? 14 : 4,
      power = size > 0.07 ? 1.7 : 1;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2,
        out = (0.25 + Math.random() * 0.45) * power,
        up = (0.7 + Math.random() * 0.6) * power;
      const bit = 0.011 * power,
        x = Math.cos(angle) * out,
        z = Math.sin(angle) * out;
      this.throw(at, color, bit, BIT_LIFE);
      this.bitSpeed[this.lastBit].set(x, up, z);
    }
  }

  /** 색종이가 그 자리 위에서 쏟아진다 */
  shower(center: THREE.Vector3, spread: number) {
    for (let i = 0; i < 110; i += 1) {
      const paper = CONFETTI[i % CONFETTI.length];
      this.tone.set(paper);
      const x = center.x + (Math.random() - 0.5) * spread,
        y = center.y + 0.5 + Math.random() * 0.7,
        z = center.z + (Math.random() - 0.5) * spread,
        life = 2.2 + Math.random();
      this.size.set(x, y, z);
      this.throw(this.size, this.tone, 0.02, life);
      const driftX = (Math.random() - 0.5) * 0.5,
        rise = 0.4 + Math.random() * 0.9,
        driftZ = (Math.random() - 0.5) * 0.5;
      this.bitSpeed[this.lastBit].set(driftX, rise, driftZ);
    }
  }

  update(dt: number) {
    for (let i = 0; i < RINGS; i += 1) {
      this.ringAge[i] += dt;
      const age = this.ringAge[i] / RING_LIFE,
        t = unit(age),
        grown = this.ringSize[i] * (0.7 + t * 1.5),
        shown = t < 1 ? grown : 0,
        fade = (1 - t) * (1 - t) * 0.85;
      this.size.setScalar(shown);
      this.matrix.compose(this.ringAt[i], this.flat, this.size);
      this.rings.setMatrixAt(i, this.matrix);
      // 더하는 빛이라 어두워지면 곧 사라지는 것이다
      this.tone.setScalar(fade);
      this.rings.setColorAt(i, this.tone);
    }
    for (let i = 0; i < BITS; i += 1) {
      const life = this.bitLife[i];
      this.bitAge[i] += dt;
      const t = this.bitAge[i] / life,
        isAlive = t < 1,
        at = this.bitAt[i],
        speed = this.bitSpeed[i];
      if (isAlive) {
        // 오래 나는 색종이는 팔랑팔랑 천천히 떨어진다
        const drag = life > 1 ? 2.4 : 0.6;
        speed.y -= GRAVITY * dt;
        const slowed = drag * dt,
          kept = 1 - unit(slowed);
        speed.multiplyScalar(kept);
        at.addScaledVector(speed, dt);
        if (at.y < 0.012) at.y = 0.012;
      }
      const rest = (1 - t) * 3,
        tail = unit(rest),
        shrink = isAlive ? this.bitSize[i] * tail : 0,
        spun = this.bitAge[i],
        roll = spun * 9 + i,
        yaw = spun * 7;
      this.turn.set(roll, yaw, i);
      this.spin.setFromEuler(this.turn);
      this.size.setScalar(shrink);
      this.matrix.compose(at, this.spin, this.size);
      this.bits.setMatrixAt(i, this.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    this.bits.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  /** 날리던 것을 모두 거둔다(한 번 더) */
  clear() {
    this.ringAge.fill(9);
    this.bitAge.fill(99);
  }

  dispose() {
    this.rings.dispose();
    this.bits.dispose();
    scrap(this.root);
  }

  /* ─── 내부 ─────────────────────────── */

  private lastBit = 0;

  private throw(at: THREE.Vector3, color: THREE.Color, size: number, life: number) {
    const bit = this.nextBit;
    this.nextBit = (bit + 1) % BITS;
    this.lastBit = bit;
    this.bitAge[bit] = 0;
    this.bitLife[bit] = life;
    this.bitSize[bit] = size * (0.7 + Math.random() * 0.6);
    this.bitAt[bit].copy(at);
    this.bits.setColorAt(bit, color);
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }
}

import * as THREE from "three";

// 튀는 과즙과 번지는 고리. 방울은 한 번에, 고리도 한 번에 그린다(InstancedMesh)

const DROPS = 150,
  RINGS = 8;
const GRAVITY = 9;
/** 고리는 과일 뒤에서 번진다(m) — 앞을 덮으면 과일이 하얗게 날아간다 */
const RING_Z = -0.35;

interface Drop {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  size: number;
  left: number;
  life: number;
}

interface Ring {
  at: THREE.Vector3;
  color: THREE.Color;
  size: number;
  age: number;
}

/** 과즙과 고리 */
export class Juice {
  readonly root = new THREE.Group();
  private readonly drops: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly rings: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly pool: Drop[] = [];
  private readonly live: Ring[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly paint = new THREE.Color();
  /** 다음 방울이 들어갈 자리(꽉 차면 가장 오래된 것부터 갈아 끼운다) */
  private cursor = 0;

  constructor() {
    const ball = new THREE.SphereGeometry(1, 8, 6),
      wet = new THREE.MeshStandardMaterial({ roughness: 0.12 });
    this.drops = new THREE.InstancedMesh(ball, wet, DROPS);
    const hoop = new THREE.RingGeometry(0.9, 1, 48);
    // 더해 그리면 검정으로 사그라들어 투명도 없이 옅어진다
    const light = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.rings = new THREE.InstancedMesh(hoop, light, RINGS);
    for (const mesh of [this.drops, this.rings]) {
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.paint);
      this.root.add(mesh);
    }
    this.rings.count = 0;
    this.rings.renderOrder = 2;
    for (let i = 0; i < DROPS; i += 1) {
      this.pool.push({
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        size: 0,
        left: 0,
        life: 1,
      });
      this.hide(i);
    }
  }

  /** (x, y) 의 반지름 r 인 겉에서 count 방울이 튄다 */
  splash(x: number, y: number, r: number, look: { color: string; count: number; power: number }) {
    this.paint.set(look.color);
    for (let i = 0; i < look.count; i += 1) {
      const drop = this.pool[this.cursor];
      const angle = (i / look.count) * Math.PI * 2 + Math.random(),
        out = look.power * (0.5 + Math.random() * 0.8);
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      const skin = r * 0.8,
        front = 0.25 + Math.random() * 0.4,
        toward = 1 + Math.random() * 2;
      drop.at.set(dx, dy, 0).multiplyScalar(skin);
      drop.at.x += x;
      drop.at.y += y;
      drop.at.z = front;
      drop.speed.set(dx, dy, 0).multiplyScalar(out);
      drop.speed.y += look.power * 0.45;
      drop.speed.z = toward;
      drop.size = 0.025 + Math.random() * 0.045 + r * 0.03;
      drop.life = 0.45 + Math.random() * 0.4;
      drop.left = drop.life;
      this.drops.setColorAt(this.cursor, this.paint);
      this.cursor = (this.cursor + 1) % DROPS;
    }
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }

  /** 번지는 고리 하나 */
  ring(x: number, y: number, size: number, color: string) {
    if (this.live.length >= RINGS) this.live.shift();
    const at = new THREE.Vector3(x, y, RING_Z),
      paint = new THREE.Color(color);
    this.live.push({ at, color: paint, size, age: 0 });
  }

  update(dt: number) {
    const { dummy } = this;
    this.pool.forEach((drop, i) => {
      if (drop.left <= 0) return;
      drop.left -= dt;
      if (drop.left <= 0) {
        this.hide(i);
        return;
      }
      drop.speed.y -= GRAVITY * dt;
      drop.at.addScaledVector(drop.speed, dt);
      const age = drop.left / drop.life,
        fading = age * 2.2,
        size = drop.size * Math.min(1, fading);
      dummy.position.copy(drop.at);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.drops.setMatrixAt(i, dummy.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
    this.showRings(dt);
  }

  dispose() {
    for (const mesh of [this.drops, this.rings]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private hide(i: number) {
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    this.drops.setMatrixAt(i, this.dummy.matrix);
  }

  private showRings(dt: number) {
    const { dummy, live, rings } = this;
    for (const ring of live) ring.age += dt / 0.42;
    while (live.length > 0 && live[0].age >= 1) live.shift();
    rings.count = live.length;
    live.forEach((ring, i) => {
      const t = Math.min(1, ring.age),
        spread = 1 - (1 - t) ** 3,
        size = ring.size * (0.7 + spread * 0.8);
      dummy.position.copy(ring.at);
      dummy.scale.set(size, size, 1);
      dummy.updateMatrix();
      rings.setMatrixAt(i, dummy.matrix);
      const fade = (1 - t) ** 1.5;
      this.paint.copy(ring.color).multiplyScalar(fade);
      rings.setColorAt(i, this.paint);
    });
    rings.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }
}

import * as THREE from "three";

// 작은 것들: 찢긴 종이 조각, 폭신한 먼지, 맞은 자리에서 번지는 고리. 종류마다 한 번에 그린다(InstancedMesh)

const SCRAPS = 220,
  PUFFS = 36,
  RINGS = 10;
const GRAVITY = 6.5;

interface Scrap {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  spin: THREE.Vector3;
  size: number;
  left: number;
  life: number;
}

interface Puff {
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

/** 조각·먼지·고리 */
export class Bits {
  readonly root = new THREE.Group();
  private readonly scraps: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly puffs: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly rings: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly scrapPool: Scrap[] = [];
  private readonly puffPool: Puff[] = [];
  private readonly ringPool: Ring[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly paint = new THREE.Color();
  private scrapAt = 0;
  private puffAt = 0;
  private ringAt = 0;

  constructor() {
    const chip = new THREE.PlaneGeometry(1, 1),
      paper = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    this.scraps = new THREE.InstancedMesh(chip, paper, SCRAPS);
    const ball = new THREE.SphereGeometry(1, 10, 8),
      dust = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    dust.depthWrite = false;
    this.puffs = new THREE.InstancedMesh(ball, dust, PUFFS);
    const hoop = new THREE.RingGeometry(0.82, 1, 40),
      // 더해 그리면 검정으로 사그라들어 투명도 없이 옅어진다
      light = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true });
    light.depthWrite = false;
    this.rings = new THREE.InstancedMesh(hoop, light, RINGS);
    for (const mesh of [this.scraps, this.puffs, this.rings]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.scraps.setColorAt(0, this.paint);
    this.rings.setColorAt(0, this.paint);
    this.rings.renderOrder = 2;
    for (let i = 0; i < SCRAPS; i += 1)
      this.scrapPool.push({
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        turn: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        size: 0,
        left: 0,
        life: 1,
      });
    for (let i = 0; i < PUFFS; i += 1)
      this.puffPool.push({
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        size: 0,
        left: 0,
        life: 1,
      });
    for (let i = 0; i < RINGS; i += 1) {
      const at = new THREE.Vector3(),
        color = new THREE.Color();
      this.ringPool.push({ at, color, size: 0, age: 9 });
    }
  }

  /** (x, y) 에서 종이 조각 count 개가 (vx, vy) 쪽으로 튄다 */
  tear(x: number, y: number, color: THREE.ColorRepresentation, count: number, push: THREE.Vector2) {
    this.paint.set(color);
    for (let i = 0; i < count; i += 1) {
      const scrap = this.scrapPool[this.scrapAt];
      const angle = Math.random() * Math.PI * 2,
        out = 0.8 + Math.random() * 2.4;
      const cos = Math.cos(angle),
        sin = Math.sin(angle),
        fromX = x + cos * 0.12,
        fromY = y + sin * 0.12,
        vx = cos * out + push.x * 0.22,
        vy = sin * out + push.y * 0.22 + 1.2,
        vz = 0.6 + Math.random() * 1.6;
      scrap.at.set(fromX, fromY, 0.1);
      scrap.speed.set(vx, vy, vz);
      scrap.turn.randomDirection().multiplyScalar(6);
      scrap.spin.randomDirection().multiplyScalar(12);
      scrap.size = 0.045 + Math.random() * 0.06;
      scrap.life = 0.7 + Math.random() * 0.7;
      scrap.left = scrap.life;
      this.scraps.setColorAt(this.scrapAt, this.paint);
      this.scrapAt = (this.scrapAt + 1) % SCRAPS;
    }
    if (this.scraps.instanceColor) this.scraps.instanceColor.needsUpdate = true;
  }

  /** 폭신한 먼지 count 덩이 */
  puff(x: number, y: number, z: number, count: number, size: number) {
    for (let i = 0; i < count; i += 1) {
      const puff = this.puffPool[this.puffAt];
      const angle = (i / count) * Math.PI + spread(0.4),
        out = 0.7 + Math.random() * 0.9;
      puff.at.set(x, y, z);
      const vx = Math.cos(angle) * out,
        vy = Math.sin(angle) * out * 0.55 + 0.2;
      puff.speed.set(vx, vy, 0);
      puff.size = size * (0.7 + Math.random() * 0.6);
      puff.life = 0.28 + Math.random() * 0.16;
      puff.left = puff.life;
      this.puffAt = (this.puffAt + 1) % PUFFS;
    }
  }

  /** 번지는 고리 */
  ring(x: number, y: number, size: number, color: THREE.ColorRepresentation) {
    const ring = this.ringPool[this.ringAt];
    ring.at.set(x, y, 0.16);
    ring.size = size;
    ring.age = 0;
    ring.color.set(color);
    this.ringAt = (this.ringAt + 1) % RINGS;
  }

  /** 한 프레임 */
  update(dt: number) {
    const { dummy } = this;
    const drag = 1 - dt * 1.4;
    this.scrapPool.forEach((scrap, i) => {
      scrap.left -= dt;
      if (scrap.left > 0) {
        scrap.speed.y -= GRAVITY * dt;
        scrap.speed.multiplyScalar(drag);
        scrap.at.addScaledVector(scrap.speed, dt);
        scrap.turn.addScaledVector(scrap.spin, dt);
      }
      const left = (scrap.left / scrap.life) * 3,
        fade = Math.min(1, left),
        size = scrap.left > 0 ? scrap.size * fade : 0;
      dummy.position.copy(scrap.at);
      dummy.rotation.set(scrap.turn.x, scrap.turn.y, scrap.turn.z);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.scraps.setMatrixAt(i, dummy.matrix);
    });
    this.puffPool.forEach((puff, i) => {
      puff.left -= dt;
      if (puff.left > 0) puff.at.addScaledVector(puff.speed, dt);
      const left = puff.left / puff.life,
        t = Math.max(0, left),
        arc = t * Math.PI,
        swell = Math.sin(arc),
        size = puff.size * swell;
      dummy.position.copy(puff.at);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.puffs.setMatrixAt(i, dummy.matrix);
    });
    this.ringPool.forEach((ring, i) => {
      ring.age += dt;
      const aged = ring.age / 0.32,
        t = Math.min(1, aged),
        dim = 1 - t,
        open = 1 - (1 - t) * (1 - t),
        size = t < 1 ? ring.size * (0.3 + open * 0.9) : 0;
      dummy.position.copy(ring.at);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.rings.setMatrixAt(i, dummy.matrix);
      this.paint.copy(ring.color).multiplyScalar(dim);
      this.rings.setColorAt(i, this.paint);
    });
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    this.scraps.instanceMatrix.needsUpdate = true;
    this.puffs.instanceMatrix.needsUpdate = true;
    this.rings.instanceMatrix.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.scraps, this.puffs, this.rings]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function spread(range: number): number {
  return (Math.random() - 0.5) * 2 * range;
}

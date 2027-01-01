import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";

import type { WorldUniforms } from "./bend";
import { portion } from "./motion";
import { BALL } from "./palette";

// 목줄: 두 손에서 강아지 등까지 이어진 통통한 줄. 팽팽하면 곧고 늘어지면 처지며, 당길 때마다 물결이 지나간다.
// 점을 매 프레임 옮기되 만들어 둔 자리에 쓴다

const RINGS = 22,
  SIDES = 6,
  THICK = 0.034;

const point = new THREE.Vector3(),
  next = new THREE.Vector3(),
  along = new THREE.Vector3(),
  across = new THREE.Vector3(),
  over = new THREE.Vector3();

/** 목줄 */
export class Leash {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly spots = blankPoints();
  private readonly normals = blankPoints();
  /** 처진 정도(m)와 지나가는 물결의 크기(m) */
  private sag = 0.3;
  private whip = 0;
  private time = 0;

  constructor(private readonly world: WorldUniforms) {
    const geometry = new THREE.BufferGeometry();
    this.spots.setUsage(THREE.DynamicDrawUsage);
    this.normals.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.spots);
    geometry.setAttribute("normal", this.normals);
    const index: number[] = [];
    for (let ring = 0; ring < RINGS - 1; ring += 1)
      for (let side = 0; side < SIDES; side += 1) {
        const a = ring * SIDES + side,
          b = ring * SIDES + ((side + 1) % SIDES);
        const c = a + SIDES,
          d = b + SIDES;
        index.push(a, b, c, b, d, c);
      }
    geometry.setIndex(index);
    const material = new THREE.MeshStandardMaterial({
      color: BALL,
      roughness: 0.6,
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** 홱 당긴다(물결이 지나간다) */
  tug(power: number) {
    this.whip = Math.max(this.whip, power);
  }

  /** from(손)에서 to(강아지)까지. slack 은 늘어진 정도(0 팽팽 .. 1) */
  update(from: THREE.Vector3, to: THREE.Vector3, slack: number, dt: number) {
    this.time = this.world.uTime.value;
    const wanted = 0.08 + slack * 0.62;
    this.sag += (wanted - this.sag) * portion(dt, 14);
    this.whip *= 1 - portion(dt, 3.2);
    for (let ring = 0; ring < RINGS; ring += 1) {
      const t = ring / (RINGS - 1);
      this.at(from, to, t, point);
      const further = t + 0.02;
      this.at(from, to, further, next);
      along.subVectors(next, point).normalize();
      across.set(0, 1, 0).cross(along).normalize();
      over.crossVectors(along, across);
      this.writeRing(ring);
    }
    this.spots.needsUpdate = true;
    this.normals.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private at(from: THREE.Vector3, to: THREE.Vector3, t: number, out: THREE.Vector3) {
    const belly = 4 * t * (1 - t);
    const { time, whip } = this;
    const behind = -time * 26,
      behindSide = -time * 21 + Math.PI / 2;
    const ripple = swing(t, 9, behind) * (0.018 + whip * 0.16) * belly;
    const hum = swing(time, 41) * 0.012 * belly;
    out.lerpVectors(from, to, t);
    out.y += -this.sag * belly + ripple + hum;
    out.x += swing(t, 8, behindSide) * whip * 0.1 * belly;
    // 땅에 묻히지 않게
    out.y = Math.max(out.y, THICK);
  }

  private writeRing(ring: number) {
    for (let side = 0; side < SIDES; side += 1) {
      const angle = (side / SIDES) * Math.PI * 2,
        c = Math.cos(angle),
        n = Math.sin(angle);
      const nx = across.x * c + over.x * n,
        ny = across.y * c + over.y * n,
        nz = across.z * c + over.z * n;
      const i = ring * SIDES + side;
      this.normals.setXYZ(i, nx, ny, nz);
      const x = point.x + nx * THICK,
        y = point.y + ny * THICK,
        z = point.z + nz * THICK;
      this.spots.setXYZ(i, x, y, z);
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function blankPoints(): THREE.BufferAttribute {
  const length = RINGS * SIDES * 3,
    room = new Float32Array(length);
  return new THREE.BufferAttribute(room, 3);
}

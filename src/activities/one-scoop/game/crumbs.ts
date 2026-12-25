import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 튀는 것들: 크림 방울, 딱 붙은 순간의 반짝이, 천장 조각, 깬 순간의 스프링클. 모두 한 번에 그린다(InstancedMesh)

const MOST = 160;
const GRAVITY = 7;

/** 어떻게 튀나 */
export interface Burst {
  count: number;
  colors: readonly THREE.ColorRepresentation[];
  size: number;
  /** 옆으로 퍼지는 빠르기·위로 솟는 빠르기(m/초) */
  out: number;
  up: number;
  seconds: number;
  /** 길쭉한 정도(1 = 동그란 방울) */
  long?: number;
  /** 중력의 몫(1 = 그대로) */
  weight?: number;
}

interface Crumb {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  size: number;
  long: number;
  weight: number;
  left: number;
  color: THREE.Color;
}

/** 튀는 조각들 */
export class Crumbs {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly crumbs: Crumb[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly spun = new THREE.Vector3();

  constructor() {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    material.envMapIntensity = 0.6;
    const drop = new THREE.SphereGeometry(1, 8, 6);
    this.mesh = new THREE.InstancedMesh(drop, material, MOST);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // 색 버퍼는 처음 그리기 전에 있어야 재질이 조각마다 다른 색을 읽는다
    const white = new THREE.Color("#ffffff");
    this.mesh.setColorAt(0, white);
  }

  /** 그 자리에서 튄다 */
  burst(at: THREE.Vector3, burst: Burst) {
    const { count, colors, size, out, up, seconds, long = 1, weight = 1 } = burst;
    const share = count / 3;
    const third = Math.ceil(share),
      few = REDUCED_MOTION ? third : count;
    for (let i = 0; i < few; i += 1) {
      if (this.crumbs.length >= MOST) this.crumbs.shift();
      const angle = (i / few) * Math.PI * 2 + Math.random() * 0.6,
        reach = out * (0.45 + Math.random() * 0.75);
      const paint = colors[i % colors.length];
      this.crumbs.push({
        at: at.clone(),
        speed: new THREE.Vector3(
          Math.cos(angle) * reach,
          up * (0.35 + Math.random() * 0.8),
          Math.sin(angle) * reach * 0.7,
        ),
        turn: new THREE.Vector3().randomDirection().multiplyScalar(8),
        size: size * (0.6 + Math.random() * 0.8),
        long,
        weight,
        left: seconds * (0.7 + Math.random() * 0.5),
        color: new THREE.Color(paint),
      });
    }
  }

  update(dt: number) {
    const { crumbs, dummy, mesh, spun } = this;
    for (let i = crumbs.length - 1; i >= 0; i -= 1) {
      const c = crumbs[i];
      c.left -= dt;
      if (c.left <= 0) {
        crumbs.splice(i, 1);
        continue;
      }
      c.speed.y -= GRAVITY * c.weight * dt;
      c.at.addScaledVector(c.speed, dt);
    }
    mesh.count = crumbs.length;
    crumbs.forEach((c, i) => {
      dummy.position.copy(c.at);
      spun.copy(c.turn).multiplyScalar(c.left);
      dummy.rotation.setFromVector3(spun);
      const fading = c.left * 5;
      const size = c.size * Math.min(1, fading);
      dummy.scale.setScalar(size);
      dummy.scale.x *= c.long;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, c.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** 모두 거둔다 */
  reset() {
    this.crumbs.length = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

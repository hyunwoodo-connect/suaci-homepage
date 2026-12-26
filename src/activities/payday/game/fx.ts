import * as THREE from "three";

import { sparkSkin } from "./skins";

// 반짝임: 받은 순간 저금통 입구에서 튀는 작은 별들. 한 번에(인스턴스) 그린다

/** 한꺼번에 떠 있을 수 있는 수 */
const ROOM = 140;
const GRAVITY = 7;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: THREE.Color;
}

/** 반짝임 */
export class Sparks {
  readonly mesh: THREE.InstancedMesh;
  private readonly live: Spark[] = [];
  private readonly spare: Spark[] = [];
  private readonly pen = new THREE.Object3D();
  private readonly skin = sparkSkin();

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1);
    const paint = new THREE.MeshBasicMaterial({
      map: this.skin,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.InstancedMesh(quad, paint, ROOM);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    const white = new THREE.Color("#ffffff");
    this.mesh.setColorAt(0, white);
  }

  /** (x, y) 에서 count 개가 power 의 세기로 위로 퍼진다 */
  burst(x: number, y: number, count: number, color: THREE.Color, power = 1) {
    for (let i = 0; i < count; i += 1) {
      if (this.live.length >= ROOM) return;
      const spark = this.spare.pop() ?? blank();
      const angle = Math.PI * (0.15 + Math.random() * 0.7),
        speed = (1.6 + Math.random() * 2.4) * power;
      spark.x = x;
      spark.y = y;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed;
      spark.age = 0;
      spark.life = 0.35 + Math.random() * 0.3;
      spark.size = (0.2 + Math.random() * 0.2) * Math.sqrt(power);
      spark.color = color;
      this.live.push(spark);
    }
  }

  /** 모두 거둔다 */
  reset() {
    this.spare.push(...this.live);
    this.live.length = 0;
  }

  update(dt: number) {
    const { live, mesh, pen } = this;
    for (let i = live.length - 1; i >= 0; i -= 1) {
      const spark = live[i];
      spark.age += dt;
      if (spark.age >= spark.life) {
        live.splice(i, 1);
        this.spare.push(spark);
        continue;
      }
      spark.vy -= GRAVITY * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
    }
    live.forEach((spark, i) => {
      const left = 1 - spark.age / spark.life,
        size = spark.size * left;
      pen.position.set(spark.x, spark.y, 0.6);
      pen.rotation.z = spark.age * 5;
      pen.scale.set(size, size, 1);
      pen.updateMatrix();
      mesh.setMatrixAt(i, pen.matrix);
      mesh.setColorAt(i, spark.color);
    });
    mesh.count = live.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.skin.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function blank(): Spark {
  return { x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, color: new THREE.Color() };
}

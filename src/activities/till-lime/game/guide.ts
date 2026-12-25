import * as THREE from "three";

import { AWNING_CREAM } from "./palette";

// 떨어질 자리: 손의 과일에서 닿을 곳까지 점선을 내리고, 닿을 곳에 과일만 한 고리를 놓는다

const DOTS = 24,
  GAP = 0.16;

/** 떨어질 자리의 표시 */
export class Guide {
  readonly root = new THREE.Group();
  private readonly dots: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly matrix = new THREE.Matrix4();
  private time = 0;

  constructor() {
    const material = new THREE.MeshBasicMaterial({
      color: AWNING_CREAM,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const dot = new THREE.CircleGeometry(0.03, 12),
      hoop = new THREE.RingGeometry(0.9, 1, 40);
    this.dots = new THREE.InstancedMesh(dot, material, DOTS);
    this.dots.frustumCulled = false;
    this.ring = new THREE.Mesh(hoop, material);
    this.root.add(this.dots, this.ring);
  }

  /** 반지름 r 인 과일이 x 의 from 높이에서 to 높이로 떨어진다. isShown 이 아니면 감춘다 */
  update(dt: number, isShown: boolean, x: number, from: number, to: number, r: number) {
    this.root.visible = isShown;
    if (!isShown) return;
    this.time += dt;
    const start = from - r - 0.06,
      end = to + r * 0.4;
    // 점이 아래로 흐른다
    const flow = (this.time * 0.55) % GAP;
    let count = 0;
    for (let y = start - flow; y > end && count < DOTS; y -= GAP) {
      this.matrix.makeTranslation(x, y, 0);
      this.dots.setMatrixAt(count, this.matrix);
      count += 1;
    }
    this.dots.count = count;
    this.dots.instanceMatrix.needsUpdate = true;
    const phase = this.time * 5,
      pulse = r * (0.97 + Math.sin(phase) * 0.03);
    this.ring.position.set(x, to, 0);
    this.ring.scale.set(pulse, pulse, 1);
  }

  dispose() {
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    this.dots.dispose();
    this.ring.geometry.dispose();
  }
}

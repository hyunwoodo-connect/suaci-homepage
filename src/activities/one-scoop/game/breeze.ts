import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 눈에 보이는 바람: 탑 꼭대기 둘레를 바람이 부는 쪽으로 스치는 흰 줄들. 소리를 꺼도 바람을 알 수 있게 — 세게 불수록 길고 빠르다

/** 줄의 수 */
const COUNT = 9;
/** 줄이 도는 너비의 반·높이(m) */
const HALF = 2,
  TALL = 3.6;
/** 가장 셀 때의 빠르기(m/초)·길이(m) */
const SPEED = 5.2,
  LENGTH = 0.9;

/** 바람 줄 */
export class Breeze {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** 흰 구름 앞에서도 보이게 줄 뒤에 까는 푸른 그늘 */
  private readonly shade: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly dummy = new THREE.Object3D();
  /** 줄마다의 가로 자리(m) */
  private readonly drift: number[] = [];

  constructor() {
    const streak = new THREE.CapsuleGeometry(0.018, 1, 2, 6);
    const lying = Math.PI / 2;
    streak.rotateZ(lying);
    const material = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.85,
    });
    this.mesh = new THREE.InstancedMesh(streak, material, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const dark = new THREE.MeshBasicMaterial({ color: "#6f7fd0", transparent: true, opacity: 0.5 });
    const thick = new THREE.CapsuleGeometry(0.034, 1, 2, 6);
    thick.rotateZ(lying);
    this.shade = new THREE.InstancedMesh(thick, dark, COUNT);
    this.shade.frustumCulled = false;
    // 같은 자리 표를 같이 쓴다 — 살짝 아래·뒤에
    this.shade.instanceMatrix = this.mesh.instanceMatrix;
    this.shade.position.set(0, -0.02, -0.02);
    this.mesh.add(this.shade);
    for (let i = 0; i < COUNT; i += 1) {
      const start = (((i * 0.618) % 1) * 2 - 1) * HALF;
      this.drift.push(start);
    }
  }

  /** 한 프레임. wind: 바람(-1..1) · topY: 꼭대기의 높이(m) */
  update(wind: number, topY: number, dt: number) {
    const power = Math.abs(wind);
    this.mesh.visible = power > 0.08;
    if (!this.mesh.visible) return;
    const { dummy, drift, mesh } = this;
    const pace = REDUCED_MOTION ? 0.4 : 1;
    for (let i = 0; i < COUNT; i += 1) {
      // 줄마다 빠르기가 조금씩 다르다
      const own = 0.7 + ((i * 0.37) % 1) * 0.6;
      let x = drift[i] + wind * SPEED * own * pace * dt;
      if (x > HALF) x -= HALF * 2;
      if (x < -HALF) x += HALF * 2;
      drift[i] = x;
      const row = i / (COUNT - 1),
        y = topY - 1 + row * TALL,
        z = i % 2 === 0 ? 0.7 : -0.7;
      // 끝에서 들고 날 때는 가늘어진다
      const edge = (1 - Math.abs(x) / HALF) * 3,
        thin = Math.min(1, edge),
        long = power * LENGTH * own;
      dummy.position.set(x, y, z);
      dummy.scale.set(long, thin, thin);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.shade.geometry.dispose();
    this.shade.material.dispose();
  }
}

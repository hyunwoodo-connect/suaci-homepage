import * as THREE from "three";

import { INK, LIME } from "@/lib/game-kit/theme";

// 흩날리는 종이: 들키면 서류가 쏟아지고, 아슬아슬하게 숨거나 도장을 찍으면 라임 조각이 튄다. 조각들을 한 번에 그린다(InstancedMesh)

/** 흩날리는 조각의 색: 들킨 서류 */
export const WHITE: readonly string[] = ["#ffffff"];
/** 아슬아슬하게 숨었을 때 */
export const LIME_ONLY: readonly string[] = [LIME];
/** 마지막 도장의 꽃가루 */
export const CONFETTI: readonly string[] = [LIME, "#ffffff", INK];

/** 한 번에 날 수 있는 조각 수 */
const MAX = 96;
const GRAVITY = 6;

/** 조각 하나 */
interface Piece {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  size: number;
  left: number;
  color: THREE.Color;
}

/** 흩날리는 조각들 */
export class Papers {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly pieces: Piece[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const geometry = new THREE.PlaneGeometry(1, 1.35);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // 조각마다 색이 다르다 — 첫 프레임부터 색 칸을 만들어 둔다(나중에 생기면 셰이더를 다시 짠다)
    const white = new THREE.Color("#ffffff");
    this.mesh.setColorAt(0, white);
  }

  /** 그 자리에서 count 장을 흩뿌린다. colors: 번갈아 쓰는 색들 */
  burst(
    at: THREE.Vector3,
    count: number,
    look: { colors: readonly string[]; size: number; rise: number },
  ) {
    const colors = look.colors.map((color) => new THREE.Color(color));
    for (let i = 0; i < count; i += 1) {
      if (this.pieces.length >= MAX) this.pieces.shift();
      const angle = (i / count) * Math.PI * 2 + Math.random();
      const out = 0.6 + Math.random() * 1.6;
      this.pieces.push({
        at: at.clone(),
        speed: new THREE.Vector3(
          Math.cos(angle) * out,
          look.rise * (0.6 + Math.random()),
          Math.sin(angle) * out,
        ),
        turn: new THREE.Vector3().randomDirection().multiplyScalar(9),
        size: look.size * (0.7 + Math.random() * 0.6),
        left: 1.1,
        color: colors[i % colors.length],
      });
    }
  }

  update(dt: number) {
    const { pieces, dummy, mesh } = this;
    for (let i = pieces.length - 1; i >= 0; i -= 1) {
      const p = pieces[i];
      p.left -= dt;
      if (p.left <= 0) {
        pieces.splice(i, 1);
        continue;
      }
      p.speed.y -= GRAVITY * dt;
      // 종이는 천천히 떨어진다
      p.speed.y = Math.max(-1.6, p.speed.y);
      p.at.addScaledVector(p.speed, dt);
      p.at.y = Math.max(0.03, p.at.y);
    }
    mesh.count = pieces.length;
    pieces.forEach((p, i) => {
      const rx = p.turn.x * p.left,
        ry = p.turn.y * p.left,
        rz = p.turn.z * p.left;
      dummy.position.copy(p.at);
      dummy.rotation.set(rx, ry, rz);
      const fading = p.left * 4,
        size = p.size * Math.min(1, fading);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, p.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

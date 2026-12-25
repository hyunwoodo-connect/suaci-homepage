import * as THREE from "three";

// 튀는 조각: 알람을 끄면 별이, 이불을 치면 깃털이 튄다. 조각들을 한 번에 그린다(InstancedMesh)

/** 한 번에 날 수 있는 조각 수 */
const MAX = 90;

/** 조각의 모습과 움직임 */
export interface Burst {
  colors: readonly string[];
  count: number;
  size: number;
  /** 튀어 오르는 빠르기(m/초)와 떨어지는 힘 */
  rise: number;
  gravity: number;
}

interface Piece {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  spin: number;
  turn: number;
  size: number;
  gravity: number;
  left: number;
  color: THREE.Color;
}

/** 튀는 조각들 */
export class Sparks {
  readonly mesh: THREE.InstancedMesh<THREE.ExtrudeGeometry, THREE.MeshBasicMaterial>;
  private readonly pieces: Piece[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2,
        reach = i % 2 === 0 ? 1 : 0.5;
      const x = Math.sin(angle) * reach,
        y = Math.cos(angle) * reach;
      if (i === 0) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    const geometry = new THREE.ExtrudeGeometry(star, { depth: 0.3, bevelEnabled: false });
    const material = new THREE.MeshBasicMaterial();
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // 첫 조각이 튀기 전에 색 칸을 만들어 둔다 — 나중에 생기면 재질을 다시 굽느라 멈칫한다
    const blank = new THREE.Color();
    this.mesh.setColorAt(0, blank);
  }

  /** 그 자리에서 튄다 */
  burst(at: THREE.Vector3, { colors, count, size, rise, gravity }: Burst) {
    for (let i = 0; i < count; i += 1) {
      if (this.pieces.length >= MAX) this.pieces.shift();
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.7,
        out = 0.7 + Math.random() * 1.5;
      const color = colors[i % colors.length];
      const speed = new THREE.Vector3(
        Math.cos(angle) * out,
        rise * (0.55 + Math.random() * 0.7),
        Math.sin(angle) * out * 0.7 + 0.5,
      );
      this.pieces.push({
        at: at.clone(),
        speed,
        spin: Math.random() * 14 - 7,
        turn: Math.random() * 6,
        size: size * (0.6 + Math.random() * 0.7),
        gravity,
        left: 0.75 + Math.random() * 0.25,
        color: new THREE.Color(color),
      });
    }
  }

  update(dt: number) {
    const { pieces, dummy, mesh } = this;
    for (let i = pieces.length - 1; i >= 0; i -= 1) {
      const piece = pieces[i];
      piece.left -= dt;
      if (piece.left <= 0) {
        pieces.splice(i, 1);
        continue;
      }
      piece.speed.y -= piece.gravity * dt;
      const kept = 1 - 1.4 * dt;
      piece.speed.multiplyScalar(kept);
      piece.at.addScaledVector(piece.speed, dt);
      piece.turn += piece.spin * dt;
    }
    mesh.count = pieces.length;
    pieces.forEach((piece, i) => {
      const fading = piece.left * 3.5,
        size = piece.size * Math.min(1, fading),
        roll = piece.turn * 0.6;
      dummy.position.copy(piece.at);
      dummy.rotation.set(-0.6, roll, piece.turn);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, piece.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

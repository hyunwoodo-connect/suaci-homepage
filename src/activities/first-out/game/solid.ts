import type * as THREE from "three";

import { Solid as Toy } from "@/lib/game-kit/solid";

/** 색 있는 조각을 모으는 그릇 — 차가 여러 대라 성기게 깎는다 */
export class Solid extends Toy {
  constructor() {
    super({ corner: 2, radius: 0.04, sides: 14, ball: [12, 8] });
  }
}

/** 메시의 도형과 재질(과 그 그림)을 치운다 */
export function scrap(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  const { map } = mesh.material as THREE.MeshStandardMaterial;
  map?.dispose();
  mesh.material.dispose();
}

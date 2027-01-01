import * as THREE from "three";

import { Solid as Toy, toyMaterial as shiny } from "@/lib/game-kit/solid";
import type { Place } from "@/lib/game-kit/solid";

/** 색 있는 조각을 모으는 그릇 — 물건을 손앞에서 크게 보므로 곱게 깎는다 */
export class Solid extends Toy {
  constructor() {
    super({ corner: 3, radius: 0.03, sides: 24, ball: [20, 14] });
  }

  /** 옆선(반지름, 높이)을 돌려 만든 모양 */
  turned(line: readonly (readonly [number, number])[], color: number, place: Place = {}) {
    const points = line.map(([x, y]) => new THREE.Vector2(x, y));
    const geometry = new THREE.LatheGeometry(points, 24);
    return this.add(geometry, color, place);
  }
}

/** 구운 색을 그대로 쓰는 반들거리는 장난감 재질 */
export function toyMaterial(roughness: number): THREE.MeshStandardMaterial {
  return shiny(roughness, 0.55);
}

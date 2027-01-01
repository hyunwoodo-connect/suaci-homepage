import * as THREE from "three";

import { Solid as Toy } from "@/lib/game-kit/solid";

/** 색 있는 조각을 모으는 그릇 — 가구를 가까이 보므로 모서리를 곱게 깎는다 */
export class Solid extends Toy {
  constructor() {
    super({ corner: 3, radius: 0.03, sides: 20, ball: [16, 10] });
  }
}

/** 옆선(반지름, 높이)을 돌려 만든 그릇 모양 */
export function lathe(line: readonly (readonly [number, number])[], segments = 28) {
  const points = line.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

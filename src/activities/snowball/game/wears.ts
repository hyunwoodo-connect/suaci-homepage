import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import type { WearKind } from "./town";

// 눈사람에게 줄 것 셋의 모양: 눈밭에 놓였을 때·눈덩이에 박혔을 때(발밑이 원점)와 눈사람이 걸쳤을 때(반지름 1 인 머리가 기준)

const QUARTER = Math.PI / 2;
/** 당근 · 모자 · 목도리의 색 */
const WEAR_PAINT = { carrot: "#ff8a3d", hat: "#ff6f91", scarf: "#4db8ff" } as const;

/** 눈밭에 놓인 모양 */
export function wearShape(kind: WearKind, toy: THREE.Material): THREE.Mesh {
  const solid = new Solid();
  if (kind === "carrot") {
    const root = new THREE.ConeGeometry(0.13, 0.62, 12);
    // 잎이 위로 오게 눈에 비스듬히 꽂혀 있다
    const tilt = Math.PI - 0.5;
    solid
      .add(root, WEAR_PAINT.carrot, { at: [0, 0.24, 0], turn: [tilt, 0, 0] })
      .ball(0.07, "#58b85c", { at: [0.04, 0.55, 0.16], size: [0.7, 1.6, 0.7] })
      .ball(0.07, "#58b85c", { at: [-0.05, 0.56, 0.12], size: [0.7, 1.5, 0.7] });
  } else if (kind === "hat") {
    solid
      .ball(0.27, WEAR_PAINT.hat, { at: [0, 0.14, 0], size: [1, 1.05, 1] })
      .ring(0.25, 0.07, "#ffffff", { at: [0, 0.1, 0], turn: [QUARTER, 0, 0] })
      .ball(0.1, "#ffffff", { at: [0, 0.45, 0] });
  } else {
    solid
      .ring(0.2, 0.085, WEAR_PAINT.scarf, { at: [0, 0.1, 0], turn: [QUARTER, 0, 0] })
      .box([0.17, 0.07, 0.42], WEAR_PAINT.scarf, { at: [0.2, 0.06, 0.26], turn: [0, 0.3, 0] }, 0.03)
      .box([0.17, 0.07, 0.07], "#ffffff", { at: [0.26, 0.06, 0.45], turn: [0, 0.3, 0] }, 0.02);
  }
  return solid.mesh(toy);
}

/** 눈사람이 걸친 모양을 반지름 1 인 머리에 더한다 */
export function wearOn(solid: Solid, kind: WearKind) {
  if (kind === "carrot") {
    const nose = new THREE.ConeGeometry(0.14, 0.7, 12);
    solid.add(nose, WEAR_PAINT.carrot, { at: [0, 0, 1.26], turn: [QUARTER, 0, 0] });
  } else if (kind === "hat")
    solid
      .ball(0.72, WEAR_PAINT.hat, { at: [0, 0.7, 0], size: [1, 0.72, 1] })
      .ring(0.66, 0.13, "#ffffff", { at: [0, 0.68, 0], turn: [QUARTER, 0, 0] })
      .ball(0.18, "#ffffff", { at: [0, 1.28, 0] });
  else
    solid
      .ring(0.78, 0.17, WEAR_PAINT.scarf, { at: [0, -0.72, 0], turn: [QUARTER, 0, 0] })
      .box([0.24, 0.62, 0.1], WEAR_PAINT.scarf, {
        at: [0.34, -1.02, 0.78],
        turn: [-0.45, 0.3, 0.1],
      });
}

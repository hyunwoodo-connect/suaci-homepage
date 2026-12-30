import * as THREE from "three";

import { Solid } from "./solid";

// 게임에 나오는 짝: 장난감 같은 고양이. +z 를 보고 발밑이 원점이다

/** 고양이 한 마리(material: toyMaterial). color: 털빛 */
export function toyCat(material: THREE.Material, color = "#5b5560"): THREE.Mesh {
  const ear = new THREE.ConeGeometry(0.035, 0.07, 8),
    otherEar = ear.clone();
  return new Solid()
    .ball(0.12, color, { at: [0, 0.16, 0], size: [0.9, 0.85, 1.5] })
    .ball(0.1, color, { at: [0, 0.3, 0.17] })
    .add(ear, color, { at: [0.055, 0.4, 0.17] })
    .add(otherEar, color, { at: [-0.055, 0.4, 0.17] })
    .ball(0.045, "#ffffff", { at: [0, 0.27, 0.25], size: [1.2, 0.8, 0.8] })
    .ball(0.014, "#ffd23f", { at: [0.04, 0.32, 0.255] })
    .ball(0.014, "#ffd23f", { at: [-0.04, 0.32, 0.255] })
    .ball(0.012, "#ff8fa3", { at: [0, 0.29, 0.285] })
    .tube(0.018, 0.022, 0.26, color, { at: [0, 0.3, -0.2], turn: [-0.5, 0, 0] })
    .tube(0.028, 0.028, 0.12, "#ffffff", { at: [0.06, 0.06, 0.1] })
    .tube(0.028, 0.028, 0.12, "#ffffff", { at: [-0.06, 0.06, 0.1] })
    .tube(0.028, 0.028, 0.12, "#ffffff", { at: [0.06, 0.06, -0.1] })
    .tube(0.028, 0.028, 0.12, "#ffffff", { at: [-0.06, 0.06, -0.1] })
    .mesh(material);
}

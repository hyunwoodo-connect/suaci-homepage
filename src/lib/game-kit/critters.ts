import * as THREE from "three";

import { Solid } from "./solid";

// 게임에 나오는 짝: 장난감 같은 고양이. +z 를 보고 발밑이 원점이다

/** 고양이 한 마리(material: toyMaterial). color: 털빛 */
export function toyCat(material: THREE.Material, color = "#5b5560"): THREE.Mesh {
  const ear = new THREE.ConeGeometry(0.035, 0.07, 8),
    otherEar = ear.clone();
  const cat = new Solid()
    .ball(0.12, color, { at: [0, 0.18, 0], size: [0.92, 0.9, 1.5] })
    .ball(0.075, "#ffffff", { at: [0, 0.19, 0.125], size: [0.95, 1.05, 0.8] })
    .ball(0.108, color, { at: [0, 0.32, 0.17], size: [1.08, 0.95, 1] })
    .add(ear, color, { at: [0.06, 0.42, 0.17], turn: [0, 0, -0.2] })
    .add(otherEar, color, { at: [-0.06, 0.42, 0.17], turn: [0, 0, 0.2] })
    .ball(0.045, "#ffffff", { at: [0, 0.29, 0.255], size: [1.25, 0.8, 0.8] })
    .ball(0.016, "#2f2a35", { at: [0.045, 0.335, 0.262] })
    .ball(0.016, "#2f2a35", { at: [-0.045, 0.335, 0.262] })
    .ball(0.012, "#ff8fa3", { at: [0, 0.31, 0.29] });
  // 다리: 몸 색의 통통한 다리가 몸에서 이어지고, 흰 발이 땅에 닿는다
  for (const x of [0.058, -0.058])
    for (const z of [0.105, -0.11]) {
      const toe = z + 0.012;
      cat
        .ball(0.042, color, { at: [x, 0.095, z], size: [1, 1.7, 1.05] })
        .ball(0.04, "#ffffff", { at: [x, 0.026, toe], size: [1, 0.65, 1.25] });
    }
  // 꼬리: 굵기가 이어지는 구슬을 휘게 늘어놓는다
  for (let i = 0; i < 12; i += 1) {
    const along = i / 11,
      bend = along * 2.3,
      y = 0.2 + Math.sin(bend) * 0.13 + along * 0.06,
      z = -0.17 - (1 - Math.cos(bend)) * 0.055 - along * 0.03,
      size = 0.03 - along * 0.006,
      fur = i > 9 ? "#ffffff" : color;
    cat.ball(size, fur, { at: [0, y, z] });
  }
  return cat.mesh(material);
}

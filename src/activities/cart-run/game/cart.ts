import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import { BODY } from "./course";

// 장난감 카트: 원점은 사람이 서는 자리(바퀴 사이), +z 가 앞이다. 앞쪽 칸에 간식이 쌓이고 사람은 뒤 칸에 선다.
// 옆판은 발목 높이까지만 와서 몸을 뚫지 않는다

/** 사람이 딛는 바닥의 높이 */
export const DECK = 0.3;
const RIM = 0.56,
  SPLIT = 0.4;
const CORAL = "#ff7f5e",
  CREAM = "#fff3e2",
  DARK = "#4a4458";

/** 카트 한 대 */
export function buildCart(toy: THREE.Material): THREE.Mesh {
  const long = BODY.front + BODY.rear,
    middle = (BODY.front - BODY.rear) / 2,
    wide = BODY.side * 2,
    floorAt = DECK - 0.03,
    lying = Math.PI / 2;
  const solid = new Solid().box([wide, 0.06, long], CREAM, { at: [0, floorAt, middle] }, 0.03);
  const inFront = BODY.front - 0.025,
    behind = 0.025 - BODY.rear,
    side = BODY.side - 0.025;
  for (const y of [0.4, RIM]) {
    const thick = y === RIM ? 0.06 : 0.035,
      color = y === RIM ? CORAL : CREAM;
    for (const x of [-side, side])
      solid.box([thick, thick, long], color, { at: [x, y, middle] }, 0.015);
    for (const z of [behind, SPLIT, inFront])
      solid.box([wide, thick, thick], color, { at: [0, y, z] }, 0.015);
  }
  // 살: 옆은 여섯, 앞뒤는 넷
  for (let i = 0; i <= 6; i += 1) {
    const z = behind + ((inFront - behind) * i) / 6;
    for (const x of [-side, side]) solid.box([0.03, 0.28, 0.03], CORAL, { at: [x, 0.42, z] }, 0.01);
  }
  for (let i = 1; i < 5; i += 1) {
    const x = -side + (side * 2 * i) / 5;
    for (const z of [behind, inFront])
      solid.box([0.03, 0.28, 0.03], CORAL, { at: [x, 0.42, z] }, 0.01);
  }
  // 손잡이와 앞의 둥근 눈
  const bar = behind - 0.08;
  solid.tube(0.035, 0.035, wide, "#caf15e", { at: [0, 0.7, bar], turn: [0, 0, lying] });
  for (const x of [-side, side]) {
    const eye = x * 0.55,
      nose = BODY.front + 0.01,
      pupil = nose + 0.045,
      stem = bar + 0.04;
    solid
      .box([0.045, 0.2, 0.045], CORAL, { at: [x, 0.62, stem], turn: [-0.35, 0, 0] }, 0.015)
      .ball(0.085, "#ffffff", { at: [eye, 0.45, nose], size: [1, 1, 0.6] })
      .ball(0.042, "#2f2a35", { at: [eye, 0.45, pupil], size: [1, 1, 0.5] });
  }
  // 바퀴
  for (const x of [-0.3, 0.3])
    for (const z of [-0.28, 0.6])
      solid
        .tube(0.03, 0.03, 0.1, DARK, { at: [x, 0.2, z] })
        .tube(0.095, 0.095, 0.07, DARK, { at: [x, 0.095, z], turn: [0, 0, lying] })
        .tube(0.045, 0.045, 0.075, "#caf15e", { at: [x, 0.095, z], turn: [0, 0, lying] });
  return solid.mesh(toy);
}

/**
 * 앞 칸에 쌓이는 i 번째 간식의 한가운데(카트 기준). 한 층에 다섯을 셋·둘로 어긋나게 놓고 다음 층은 둘·셋으로 바꿔,
 * 이웃한 가운데끼리 늘 0.19m 넘게 떨어진다 — 어떻게 눕혀도 서로 뚫지 않는다
 */
export function binSpot(i: number, out: THREE.Vector3): THREE.Vector3 {
  const layers = i / LAYER,
    layer = Math.floor(layers),
    place = i % LAYER,
    isOdd = layer % 2 === 1,
    many = isOdd ? 2 : 3,
    isBack = place < many,
    inRow = isBack ? many : LAYER - many,
    column = isBack ? place : place - many,
    x = (column - (inRow - 1) / 2) * 0.25,
    z = isBack ? 0.505 : 0.675,
    y = DECK + 0.1 + layer * 0.165;
  return out.set(x, y, z);
}

/** 한 층에 놓이는 수 */
export const LAYER = 5;
/** 앞 칸에 보이는 간식의 수 */
export const BIN = LAYER * 3;

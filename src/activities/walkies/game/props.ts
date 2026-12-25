import type * as THREE from "three";

import type { ThingKind } from "./course";
import * as C from "./palette";
import { Toy } from "./toy";

// 길 위의 것: 멀리서도 무엇을 해야 하는지 모양으로 읽히게 짓는다 —
// 낮고 납작하면 뛴다(벤치), 위에 걸려 있으면 숙인다(현수막), 크고 꽉 차면 비킨다(수레·유아차)

/** 길 위의 것의 모양을 짓는다(가운데가 원점, 오는 사람은 +z 쪽에 있다) */
export function buildProp(kind: ThingKind): THREE.BufferGeometry {
  return BUILDERS[kind]();
}

/* ─── 내부 ─────────────────────────── */

const HALF_TURN = Math.PI / 2;

const BUILDERS: Readonly<Record<ThingKind, () => THREE.BufferGeometry>> = {
  ball: buildBall,
  bone: buildBone,
  bench: buildBench,
  gate: buildGate,
  cart: buildCart,
  stroller: buildStroller,
  puddle: buildPuddle,
  pigeons: buildPigeon,
};

function buildBall(): THREE.BufferGeometry {
  return new Toy()
    .ball(0.27, ["#a6dc12", C.BALL], {}, 13)
    .ring(0.235, 0.028, C.WHITE, { at: [0, 0, 0.15], turn: [0.35, 0.5, 0] })
    .ring(0.235, 0.028, C.WHITE, { at: [0, 0, -0.15], turn: [-0.35, 0.5, 0] })
    .build();
}

function buildBone(): THREE.BufferGeometry {
  const toy = new Toy().pill(0.12, 0.5, ["#ffe9c4", C.WHITE], { turn: [0, 0, HALF_TURN] });
  for (const side of [-1, 1])
    for (const up of [-1, 1]) {
      const x = side * 0.36,
        y = up * 0.13;
      toy.ball(0.17, ["#ffe9c4", C.WHITE], { at: [x, y, 0] }, 10);
    }
  return toy.build();
}

function buildBench(): THREE.BufferGeometry {
  const toy = new Toy();
  for (const z of [-0.2, 0, 0.2])
    toy.box([1.34, 0.08, 0.17], ["#ff6a3d", "#ff8f4d"], { at: [0, 0.42, z] }, 0.035);
  for (const x of [-0.5, 0.5]) {
    toy.box([0.1, 0.38, 0.1], C.WHITE, { at: [x, 0.2, -0.17] });
    toy.box([0.1, 0.38, 0.1], C.WHITE, { at: [x, 0.2, 0.17] });
    toy.box([0.12, 0.08, 0.56], C.WHITE, { at: [x, 0.35, 0] });
  }
  return toy.build();
}

function buildGate(): THREE.BufferGeometry {
  const toy = new Toy();
  for (const x of [-0.69, 0.69]) {
    toy.tube(0.045, 0.055, 2.15, C.WHITE, { at: [x, 1.07, 0] }, 7);
    toy.ball(0.1, C.YELLOW, { at: [x, 2.18, 0] }, 8);
    toy.tube(0.17, 0.2, 0.1, C.DARK, { at: [x, 0.05, 0] }, 10);
  }
  // 줄무늬 천: 밑단이 물결친다
  const stripes = 7;
  for (let i = 0; i < stripes; i += 1) {
    const x = -0.57 + (i * 1.14) / (stripes - 1),
      drop = i % 2 === 0 ? 0 : 0.07;
    const paint = i % 2 === 0 ? C.BLUE : C.WHITE;
    const tall = 0.86 + drop,
      y = 1.6 - drop / 2;
    toy.box([0.2, tall, 0.07], paint, { at: [x, y, 0] });
  }
  toy.box([1.4, 0.09, 0.11], C.YELLOW, { at: [0, 2.05, 0] });
  return toy.build();
}

function buildCart(): THREE.BufferGeometry {
  const toy = new Toy()
    .box([1.24, 0.46, 0.8], [C.WOOD_DARK, C.WOOD], { at: [0, 0.62, 0] }, 0.08)
    .box([1.32, 0.08, 0.88], C.CREAM, { at: [0, 0.86, 0] });
  for (const x of [-0.42, 0.42]) {
    toy.ring(0.25, 0.055, C.DARK, { at: [x, 0.3, 0.44] });
    toy.tube(0.08, 0.08, 0.12, C.YELLOW, { at: [x, 0.3, 0.44], turn: [HALF_TURN, 0, 0] });
  }
  for (const x of [-0.56, 0.56])
    for (const z of [-0.34, 0.34]) toy.tube(0.03, 0.03, 1.0, C.WHITE, { at: [x, 1.32, z] }, 6);
  // 과일 산: 색을 섞지 않고 상자마다 한 가지로
  const fruits = [C.RED, C.ORANGE, "#ff6fa3"] as const;
  fruits.forEach((fruit, box) => {
    for (let i = 0; i < 5; i += 1) {
      const x = -0.4 + box * 0.4 + ((i % 3) - 1) * 0.12,
        y = 0.96 + (i > 3 ? 0.13 : 0),
        z = i < 3 ? 0.24 : 0.04;
      toy.ball(0.1, fruit, { at: [x, y, z] }, 6);
    }
  });
  awning(toy, 1.46, 1.02, 1.92, C.RED);
  return toy.build();
}

function buildStroller(): THREE.BufferGeometry {
  const toy = new Toy()
    .ball(0.46, ["#1d5fe0", C.BLUE], { at: [0, 0.72, 0], size: [1.12, 0.78, 1.25] }, 13)
    .box([0.94, 0.09, 1.1], C.WHITE, { at: [0, 0.82, 0] })
    .box([0.72, 0.16, 0.64], [C.CREAM, C.WHITE], { at: [0, 0.88, 0.16] }, 0.08);
  // 덮개: 반 갈린 공
  const hood = 0.5;
  for (let i = 0; i < 4; i += 1) {
    const turn = -0.15 + i * 0.4,
      paint = i % 2 === 0 ? C.YELLOW : C.WHITE;
    toy.ring(hood, 0.13, paint, { at: [0, 0.86, -0.12], turn: [-turn, 0, 0] }, Math.PI);
  }
  toy.ring(0.42, 0.035, C.DARK, { at: [0, 0.98, 0.62], turn: [0.5, 0, 0] }, Math.PI);
  for (const x of [-0.42, 0.42])
    for (const z of [-0.36, 0.36]) {
      toy.tube(0.22, 0.22, 0.1, C.DARK, { at: [x, 0.22, z], turn: [0, 0, HALF_TURN] }, 12);
      toy.tube(0.11, 0.11, 0.13, C.WHITE, { at: [x, 0.22, z], turn: [0, 0, HALF_TURN] }, 8);
      const legX = x * 0.9,
        legZ = z * 0.8;
      toy.box([0.05, 0.34, 0.05], C.STEEL, { at: [legX, 0.42, legZ] });
    }
  return toy.build();
}

function buildPuddle(): THREE.BufferGeometry {
  const flat = 0.02;
  return new Toy()
    .ball(0.6, C.WATER_LIGHT, { at: [0, 0.012, 0], size: [1.05, flat, 1.3] }, 20)
    .ball(0.52, C.WATER, { at: [0.02, 0.02, 0.02], size: [1.05, flat, 1.3] }, 20)
    .ball(0.13, C.WHITE, { at: [-0.22, 0.03, -0.28], size: [1.6, flat, 0.7] }, 10)
    .build();
}

// 비둘기 한 마리(옆으로 편 날개는 셰이더가 접고 편다 — birds)
function buildPigeon(): THREE.BufferGeometry {
  return new Toy()
    .ball(0.15, ["#8d9bb0", "#b9c6d8"], { at: [0, 0.17, 0], size: [0.85, 0.85, 1.35] }, 8)
    .ball(0.085, ["#4fae9c", "#7a88a0"], { at: [0, 0.33, -0.15] }, 7)
    .box([0.12, 0.03, 0.2], "#6d7a90", { at: [0, 0.2, 0.24] })
    .tube(0, 0.03, 0.08, C.ORANGE, { at: [0, 0.32, -0.26], turn: [-HALF_TURN, 0, 0] }, 5)
    .ball(0.17, ["#dfe7f1", C.WHITE], { at: [-0.23, 0.24, 0], size: [1, 0.12, 0.72] }, 7)
    .ball(0.17, ["#dfe7f1", C.WHITE], { at: [0.23, 0.24, 0], size: [1, 0.12, 0.72] }, 7)
    .build();
}

/** 줄무늬 차양: 앞으로 비스듬히 내려오고 밑단이 둥글다 */
export function awning(toy: Toy, width: number, depth: number, y: number, color: string) {
  const stripes = 6,
    step = width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    const x = -width / 2 + step * (i + 0.5),
      paint = i % 2 === 0 ? color : C.WHITE;
    toy.box([step, 0.06, depth], paint, { at: [x, y, 0], turn: [0.2, 0, 0] });
    const hemY = y - depth * 0.1 - 0.07,
      hemZ = depth * 0.49;
    toy.box([step, 0.17, 0.04], paint, { at: [x, hemY, hemZ] });
  }
}

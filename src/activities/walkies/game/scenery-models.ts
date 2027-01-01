import type * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";

import * as C from "./palette";
import { awning } from "./props";
import { Toy } from "./toy";

// 길가의 풍경: 구간마다 다른 장난감 동네. 앞(+z)이 길을 보게 짓고 심는 쪽(scenery)이 돌려 놓는다.
// 사람은 얼굴 없는 매끈한 장난감이다

/** 풍경의 모양 하나하나 */
export type SceneryModel = keyof typeof SCENERY_BUILDERS;

const QUARTER = Math.PI / 2;

/** 풍경의 모양을 짓는 법 */
export const SCENERY_BUILDERS = {
  blossom: () => buildTree(["#ff6fa6", C.BLOSSOM_LIGHT], ["#ff8fb9", "#ffd9e7"]),
  tree: () => buildTree([C.LEAF, C.LEAF_LIGHT], ["#43bb4f", "#a5ec66"]),
  bush: buildBush,
  flowers: buildFlowers,
  lamp: buildLamp,
  walker: () => buildPerson(C.RED, C.DARK, true),
  sitter: buildPicnic,
  houseA: () => buildHouse(["#ffcf6b", "#ffdf94"], C.RED, 3),
  houseB: () => buildHouse(["#ff9db5", "#ffbccd"], C.BLUE, 2),
  houseC: () => buildHouse(["#8fdcf0", "#b5ebf8"], C.ORANGE, 3),
  stall: buildStall,
  shopper: () => buildPerson(C.YELLOW, C.BLUE, false),
  bunting: buildBunting,
  fountain: buildFountain,
  topiary: buildTopiary,
  balloons: buildBalloons,
  statue: buildStatue,
  railing: buildRailing,
  boat: buildBoat,
  arch: buildArch,
} satisfies Record<string, () => THREE.BufferGeometry>;

/* ─── 내부 ─────────────────────────── */

function buildTree(crown: C2, tuft: C2): THREE.BufferGeometry {
  return new Toy()
    .tube(0.13, 0.2, 1.5, ["#8d5439", C.TRUNK], { at: [0, 0.75, 0] }, 6)
    .ball(0.98, crown, { at: [0, 2.15, 0], size: [1, 0.9, 1] }, 9)
    .ball(0.68, crown, { at: [0.72, 1.95, 0.2] }, 7)
    .ball(0.7, crown, { at: [-0.7, 2.02, -0.1] }, 7)
    .ball(0.66, tuft, { at: [0.12, 2.86, 0.05] }, 7)
    .ball(0.52, tuft, { at: [-0.3, 2.3, 0.68] }, 7)
    .build();
}

type C2 = readonly [string, string];

function buildBush(): THREE.BufferGeometry {
  const paint: C2 = ["#2fa046", C.LEAF_LIGHT];
  return new Toy()
    .ball(0.46, paint, { at: [0, 0.32, 0] }, 8)
    .ball(0.36, paint, { at: [0.45, 0.24, 0.08] }, 7)
    .ball(0.34, paint, { at: [-0.42, 0.22, 0.05] }, 7)
    .build();
}

function buildFlowers(): THREE.BufferGeometry {
  const toy = new Toy();
  const petals = [C.WHITE, C.YELLOW, "#ff5f8f", C.VIOLET] as const;
  petals.forEach((paint, i) => {
    const angle = i * 2.4,
      reach = 0.16 + i * 0.07,
      x = Math.cos(angle) * reach,
      z = Math.sin(angle) * reach,
      y = 0.2 + (i % 3) * 0.05;
    const stem = y / 2,
      heart = y + 0.045;
    toy.tube(0.012, 0.016, y, C.LEAF, { at: [x, stem, z] }, 3);
    toy.ball(0.085, paint, { at: [x, y, z], size: [1, 0.55, 1] }, 4);
    toy.ball(0.035, C.ORANGE, { at: [x, heart, z] }, 4);
  });
  return toy.build();
}

function buildLamp(): THREE.BufferGeometry {
  return new Toy()
    .tube(0.16, 0.2, 0.18, C.DARK, { at: [0, 0.09, 0] }, 12)
    .tube(0.05, 0.065, 2.9, C.DARK, { at: [0, 1.5, 0] }, 8)
    .ring(0.3, 0.035, C.DARK, { at: [0, 2.9, 0.3], turn: [0, QUARTER, 0] }, Math.PI)
    .ball(0.21, ["#ffe9a8", C.WHITE], { at: [0, 2.78, 0.6] }, 12)
    .tube(0.08, 0.2, 0.1, C.DARK, { at: [0, 2.98, 0.6] }, 12)
    .build();
}

// 서서 구경하는 사람(한 팔을 들어 응원하거나 장바구니를 들었다)
function buildPerson(shirt: string, pants: string, isWaving: boolean): THREE.BufferGeometry {
  const skin: C2 = ["#f0b48c", "#ffd2ae"];
  const toy = new Toy()
    .pill(0.095, 0.42, pants, { at: [-0.11, 0.36, 0] })
    .pill(0.095, 0.42, pants, { at: [0.11, 0.36, 0] })
    .pill(0.22, 0.36, shirt, { at: [0, 0.92, 0] })
    .ball(0.25, skin, { at: [0, 1.5, 0] }, 10)
    .ball(0.265, pants, { at: [0, 1.57, -0.035], size: [1, 0.8, 1] }, 9)
    .pill(0.065, 0.36, shirt, { at: [-0.3, 0.92, 0.02], turn: [0, 0, -0.25] });
  if (isWaving) toy.pill(0.065, 0.4, skin, { at: [0.33, 1.24, 0], turn: [0, 0, -0.45] });
  else {
    toy.pill(0.065, 0.36, shirt, { at: [0.3, 0.92, 0.02], turn: [0, 0, 0.25] });
    toy.box([0.3, 0.3, 0.18], C.CREAM, { at: [0.4, 0.5, 0.05] });
    toy.ball(0.1, C.LEAF, { at: [0.36, 0.7, 0.05] }, 6);
    toy.ball(0.09, C.RED, { at: [0.47, 0.67, 0.05] }, 6);
  }
  return toy.build();
}

// 돗자리에 앉은 둘과 바구니
function buildPicnic(): THREE.BufferGeometry {
  const toy = new Toy();
  for (let i = 0; i < 6; i += 1) {
    const x = -1 + i * 0.4,
      paint = i % 2 === 0 ? C.RED : C.WHITE;
    toy.box([0.4, 0.035, 1.6], paint, { at: [x, 0.02, 0] });
  }
  const people = [
    [-0.55, C.SKY],
    [0.45, C.YELLOW],
  ] as const;
  for (const [x, shirt] of people) {
    toy.pill(0.22, 0.26, shirt, { at: [x, 0.42, -0.2] });
    toy.ball(0.24, ["#f0b48c", "#ffd2ae"], { at: [x, 0.93, -0.18] }, 9);
    toy.ball(0.255, C.WOOD_DARK, { at: [x, 1.0, -0.22], size: [1, 0.8, 1] }, 9);
    toy.pill(0.09, 0.4, C.DARK, { at: [x, 0.14, 0.18], turn: [QUARTER, 0, 0] });
  }
  toy.box([0.46, 0.28, 0.34], [C.WOOD_DARK, C.WOOD], { at: [0, 0.18, 0.45] }, 0.08);
  toy.ring(0.2, 0.03, C.WOOD, { at: [0, 0.3, 0.45] }, Math.PI);
  return toy.build();
}

// 시장의 가게: 아래는 차양과 진열대, 위는 창과 화분
function buildHouse(wall: C2, shade: string, floors: number): THREE.BufferGeometry {
  const height = 1.9 + floors * 1.35,
    middle = height / 2,
    roof = height + 0.1;
  const toy = new Toy()
    .box([4.2, height, 2.6], wall, { at: [0, middle, -1.3] }, 0.16)
    .box([4.5, 0.26, 2.9], C.WHITE, { at: [0, roof, -1.3] }, 0.1)
    .box([1.5, 1.3, 0.1], ["#3a6f94", "#8fd0ee"], { at: [-0.95, 0.95, 0.02] })
    .box([0.95, 1.65, 0.1], shade, { at: [0.95, 0.85, 0.02] })
    .ball(0.055, C.YELLOW, { at: [0.65, 0.85, 0.1] }, 5)
    .box([1.75, 0.34, 0.55], [C.WOOD_DARK, C.WOOD], { at: [-0.95, 0.2, 0.32] });
  for (let i = 0; i < 5; i += 1) {
    const x = -1.6 + i * 0.32,
      paint = i % 2 === 0 ? C.ORANGE : C.RED;
    toy.ball(0.15, paint, { at: [x, 0.45, 0.34] }, 6);
  }
  awning(toy, 3.9, 1.15, 2.1, shade);
  for (let floor = 0; floor < floors; floor += 1) {
    const y = 3.05 + floor * 1.35,
      sill = y - 0.48,
      pot = y - 0.33;
    for (const x of [-1.2, 0, 1.2]) {
      toy.box([0.72, 0.9, 0.1], C.WHITE, { at: [x, y, 0.02] });
      toy.box([0.56, 0.74, 0.1], ["#5fa9d3", "#bfe9fb"], { at: [x, y, 0.05] });
      toy.box([0.7, 0.13, 0.2], shade, { at: [x, sill, 0.12] });
    }
    toy.ball(0.16, [C.LEAF, C.LEAF_LIGHT], { at: [-1.2, pot, 0.14] }, 5);
    toy.ball(0.14, C.BLOSSOM, { at: [1.2, pot, 0.14] }, 5);
  }
  return toy.build();
}

function buildStall(): THREE.BufferGeometry {
  const toy = new Toy()
    .box([1.7, 0.7, 0.8], [C.WOOD_DARK, C.WOOD], { at: [0, 0.36, 0] })
    .box([1.8, 0.07, 0.9], C.CREAM, { at: [0, 0.74, 0] });
  const goods = [C.LEAF, C.RED, C.VIOLET, C.ORANGE] as const;
  goods.forEach((paint, box) => {
    for (let i = 0; i < 4; i += 1) {
      const x = -0.63 + box * 0.42 + (i % 2) * 0.17,
        z = i < 2 ? 0.22 : -0.02;
      toy.ball(0.11, paint, { at: [x, 0.86, z] }, 5);
    }
  });
  for (const x of [-0.8, 0.8]) toy.tube(0.035, 0.035, 1.3, C.WHITE, { at: [x, 1.35, -0.3] }, 6);
  awning(toy, 1.95, 1.15, 2.05, C.MINT);
  return toy.build();
}

// 길을 가로질러 걸린 깃발 줄
function buildBunting(): THREE.BufferGeometry {
  const toy = new Toy();
  const paints = [C.RED, C.YELLOW, C.BLUE, C.WHITE, C.MINT] as const;
  const count = 17;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1),
      x = -4.8 + t * 9.6,
      y = 5.1 - swing(t, Math.PI) * 0.95,
      flag = y - 0.22,
      slope = (t - 0.5) * 0.62;
    const paint = paints[i % paints.length];
    toy.tube(0.21, 0, 0.42, paint, { at: [x, flag, 0], size: [1, 1, 0.12] }, 3);
    toy.box([0.62, 0.03, 0.03], C.WHITE, { at: [x, y, 0], turn: [0, 0, slope] });
  }
  return toy.build();
}

function buildFountain(): THREE.BufferGeometry {
  const toy = new Toy()
    .tube(2.2, 2.35, 0.5, [C.STONE, C.WHITE], { at: [0, 0.25, 0] }, 20)
    .tube(1.98, 1.98, 0.1, C.WATER, { at: [0, 0.49, 0] }, 20)
    .tube(0.28, 0.42, 1.3, [C.STONE, C.WHITE], { at: [0, 0.9, 0] }, 14)
    .tube(1.05, 0.5, 0.26, C.WHITE, { at: [0, 1.6, 0] }, 14)
    .tube(0.93, 0.93, 0.06, C.WATER, { at: [0, 1.72, 0] }, 14)
    .pill(0.13, 1.2, [C.WATER_LIGHT, C.WHITE], { at: [0, 2.3, 0] })
    .ball(0.24, C.WHITE, { at: [0, 3.0, 0] }, 8);
  // 여덟 갈래 물줄기
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4,
      x = Math.cos(angle),
      z = Math.sin(angle);
    toy.ring(0.42, 0.055, [C.WATER_LIGHT, C.WHITE], {
      at: [x * 1.25, 1.45, z * 1.25],
      turn: [0, -angle, 0],
      size: [1, 2, 1],
    }, Math.PI); // prettier-ignore
    const splashX = x * 1.67,
      splashZ = z * 1.67;
    toy.ball(0.14, C.WHITE, { at: [splashX, 0.6, splashZ] }, 7);
  }
  return toy.build();
}

function buildTopiary(): THREE.BufferGeometry {
  const leaf: C2 = ["#259a45", "#6fd957"];
  return new Toy()
    .tube(0.42, 0.32, 0.5, [C.ORANGE, "#ffb867"], { at: [0, 0.25, 0] }, 14)
    .tube(0.06, 0.06, 0.7, C.TRUNK, { at: [0, 0.75, 0] }, 6)
    .ball(0.52, leaf, { at: [0, 1.25, 0] }, 11)
    .ball(0.38, leaf, { at: [0, 1.95, 0] }, 9)
    .ball(0.24, leaf, { at: [0, 2.45, 0] }, 8)
    .build();
}

function buildBalloons(): THREE.BufferGeometry {
  const toy = new Toy().box([0.5, 0.4, 0.5], C.WHITE, { at: [0, 0.2, 0] }, 0.08);
  const paints = [C.RED, C.YELLOW, C.SKY, C.BLOSSOM, C.VIOLET, C.ORANGE] as const;
  paints.forEach((paint, i) => {
    const angle = i * 1.05,
      x = Math.cos(angle) * 0.42,
      z = Math.sin(angle) * 0.42,
      y = 2.35 + (i % 3) * 0.42;
    toy.ball(0.31, [paint, paint], { at: [x, y, z], size: [1, 1.18, 1] }, 9);
    const length = y - 0.6,
      middle = [x * 0.5, y / 2 + 0.05, z * 0.5] as const;
    toy.tube(0.008, 0.008, length, C.WHITE, { at: middle }, 4);
  });
  return toy.build();
}

// 광장의 조각상: 받침 위의 커다란 뼈다귀
function buildStatue(): THREE.BufferGeometry {
  const gold: C2 = ["#f0a81c", "#ffe27a"];
  const toy = new Toy()
    .box([1.6, 0.3, 1.6], C.STONE, { at: [0, 0.15, 0] })
    .box([1.15, 1.1, 1.15], [C.STONE, C.WHITE], { at: [0, 0.85, 0] })
    .box([1.35, 0.14, 1.35], C.WHITE, { at: [0, 1.45, 0] })
    .pill(0.2, 1.1, gold, { at: [0, 2.4, 0], turn: [0, 0, 0.5] });
  const ends = [
    [-0.52, 3.12],
    [-0.16, 3.3],
    [0.16, 1.72],
    [0.52, 1.88],
  ] as const;
  for (const [x, y] of ends) toy.ball(0.3, gold, { at: [x, y, 0] }, 9);
  return toy.build();
}

function buildRailing(): THREE.BufferGeometry {
  const toy = new Toy()
    .box([4.02, 0.09, 0.11], C.WHITE, { at: [0, 0.92, 0] })
    .box([4.02, 0.06, 0.07], C.WHITE, { at: [0, 0.5, 0] })
    .box([4.02, 0.16, 0.34], C.STONE, { at: [0, 0.08, 0] });
  for (const x of [-1.5, -0.5, 0.5, 1.5]) toy.box([0.09, 0.86, 0.09], C.WHITE, { at: [x, 0.5, 0] });
  return toy.build();
}

// 오리 배
function buildBoat(): THREE.BufferGeometry {
  return new Toy()
    .ball(1, [C.YELLOW, "#ffe88a"], { at: [0, 0.3, 0], size: [0.8, 0.5, 1.35] }, 16)
    .ball(0.46, [C.YELLOW, "#ffe88a"], { at: [0, 1.35, 0.95] }, 14)
    .tube(0.24, 0.36, 0.8, C.YELLOW, { at: [0, 0.85, 0.85] }, 12)
    .ball(0.2, C.ORANGE, { at: [0, 1.28, 1.42], size: [1.1, 0.5, 1] }, 10)
    .ball(0.06, C.DARK, { at: [0.3, 1.46, 1.26] }, 7)
    .ball(0.06, C.DARK, { at: [-0.3, 1.46, 1.26] }, 7)
    .box([1.3, 0.1, 1.5], C.WHITE, { at: [0, 1.75, -0.35] })
    .tube(0.04, 0.04, 1.1, C.WHITE, { at: [0.5, 1.2, -0.9] }, 5)
    .tube(0.04, 0.04, 1.1, C.WHITE, { at: [-0.5, 1.2, -0.9] }, 5)
    .build();
}

// 구간이 바뀌는 자리의 풍선 아치
function buildArch(): THREE.BufferGeometry {
  const toy = new Toy();
  const paints = [C.WHITE, C.BLOSSOM, C.YELLOW, C.SKY] as const;
  const count = 25;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / (count - 1)) * Math.PI,
      x = Math.cos(angle) * 3.35,
      y = 0.3 + Math.sin(angle) * 4.1,
      isBig = i % 2 === 1,
      puff = isBig ? 0.43 : 0.36,
      z = isBig ? 0.18 : 0;
    const paint = paints[i % paints.length];
    toy.ball(puff, paint, { at: [x, y, z] }, 8);
  }
  return toy.build();
}

import * as THREE from "three";

import type { Kind } from "./items";
import * as C from "./palette";
import { Solid, toyMaterial } from "./solid";

// 물건의 모양. 종류마다 한 덩이(드로콜 하나)이고, 떼어지는 라벨만 따로다. 통과 같은 색이라 글 없이 짝이 보인다:
// 페트는 파랑, 캔은 노랑, 상자는 골판지, 일반쓰레기는 흰 바탕에 분홍 얼룩

/** 모양이 다른 물건(라벨 붙은 페트병은 페트병에 라벨을, 고양이 상자는 열린 상자에 고양이를 얹는다) */
export type Shape = "pet" | "can" | "box" | "openBox" | "pizza" | "cup" | "bigBox";

/** 물건 → 그 몸의 모양 */
export const SHAPE_OF: Readonly<Record<Kind, Shape>> = {
  pet: "pet",
  petLabel: "pet",
  can: "can",
  box: "box",
  catBox: "openBox",
  pizza: "pizza",
  cup: "cup",
  bigBox: "bigBox",
};

/** 물건의 키(m) — 손에 쥐는 자리와 통에 떨어지는 깊이에 쓴다 */
export const HEIGHT_OF: Readonly<Record<Shape, number>> = {
  pet: 0.6,
  can: 0.4,
  box: 0.4,
  openBox: 0.42,
  pizza: 0.56,
  cup: 0.42,
  bigBox: 0.62,
};

/** 눕힌 원통을 앞을 보게 세우는 각 */
const FLAT = Math.PI / 2;

/** 물건의 모양들과 재질 */
export class ItemKit {
  readonly material = toyMaterial(0.36);
  readonly labelMaterial = new THREE.MeshStandardMaterial({ color: C.LABEL, roughness: 0.5 });
  readonly label = new THREE.CylinderGeometry(0.152, 0.152, 0.2, 24, 1, true);
  private readonly shapes: Readonly<Record<Shape, THREE.BufferGeometry>> = {
    pet: buildPet(),
    can: buildCan(),
    box: buildBox(0.46, 0.38, 0.4),
    openBox: buildOpenBox(),
    pizza: buildPizza(),
    cup: buildCup(),
    bigBox: buildBox(0.74, 0.6, 0.58),
  };

  constructor() {
    this.labelMaterial.side = THREE.DoubleSide;
  }

  /** 그 모양 */
  shape(shape: Shape): THREE.BufferGeometry {
    return this.shapes[shape];
  }

  /** 치운다 */
  dispose() {
    for (const geometry of Object.values(this.shapes)) geometry.dispose();
    this.label.dispose();
    this.material.dispose();
    this.labelMaterial.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function buildPet(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.turned(
    [
      [0, -0.3],
      [0.11, -0.3],
      [0.145, -0.27],
      [0.145, -0.16],
      [0.13, -0.12],
      [0.145, -0.08],
      [0.145, 0.06],
      [0.13, 0.1],
      [0.06, 0.2],
      [0.052, 0.24],
      [0, 0.24],
    ],
    C.PET_BODY,
  );
  solid.tube(0.062, 0.062, 0.07, C.PET_CAP, { at: [0, 0.265, 0] });
  return solid.build();
}

function buildCan(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.tube(0.135, 0.135, 0.34, C.CAN_BODY);
  solid.tube(0.137, 0.137, 0.09, C.CAN_BAND, { at: [0, -0.03, 0] });
  solid.tube(0.118, 0.135, 0.03, C.CAN_TOP, { at: [0, 0.185, 0] });
  solid.tube(0.135, 0.118, 0.03, C.CAN_TOP, { at: [0, -0.185, 0] });
  solid.box([0.07, 0.012, 0.04], C.CAN_BAND, { at: [0.02, 0.203, 0] }, 0.005);
  return solid.build();
}

function buildBox(width: number, height: number, depth: number): THREE.BufferGeometry {
  const solid = new Solid();
  solid.box([width, height, depth], C.KRAFT, {}, 0.035);
  // 위와 앞을 타고 내려오는 테이프
  const top = height / 2 + 0.002,
    front = depth / 2 + 0.002,
    lap = height * 0.32,
    lapY = height / 2 - lap / 2,
    tape = width * 0.2;
  solid.box([tape, 0.008, depth], C.TAPE, { at: [0, top, 0] }, 0.003);
  solid.box([tape, lap, 0.008], C.TAPE, { at: [0, lapY, front] }, 0.003);
  solid.box(
    [width * 0.3, height * 0.2, 0.008],
    C.KRAFT_DARK,
    {
      at: [-width * 0.24, -height * 0.18, front],
    },
    0.003,
  );
  return solid.build();
}

// 날개가 열린 상자 — 안에서 고양이가 잔다
function buildOpenBox(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.box([0.5, 0.34, 0.42], C.KRAFT, {}, 0.03);
  solid.box([0.44, 0.02, 0.36], C.KRAFT_DARK, { at: [0, 0.165, 0] }, 0.005);
  solid.box([0.2, 0.012, 0.42], C.KRAFT, { at: [-0.33, 0.2, 0], turn: [0, 0, -0.5] }, 0.005);
  solid.box([0.2, 0.012, 0.42], C.KRAFT, { at: [0.33, 0.2, 0], turn: [0, 0, 0.5] }, 0.005);
  solid.box([0.5, 0.012, 0.16], C.KRAFT, { at: [0, 0.2, -0.27], turn: [0.6, 0, 0] }, 0.005);
  solid.box([0.16, 0.1, 0.008], C.TAPE, { at: [0, -0.02, 0.212] }, 0.003);
  return solid.build();
}

// 기름 밴 피자 상자: 납작한 흰 상자에 분홍 얼룩, 뚜껑에 조각 그림. 얼굴을 이쪽으로 세워 든다
function buildPizza(): THREE.BufferGeometry {
  const solid = new Solid();
  const face = 0.05;
  solid.box([0.56, 0.56, 0.09], C.PIZZA_BOX, {}, 0.025);
  const slice = new THREE.CylinderGeometry(0.17, 0.17, 0.012, 3);
  solid.add(slice, C.SAUCE, { at: [-0.02, 0.04, face], turn: [FLAT, 0, 0] });
  const stains: readonly (readonly [number, number, number])[] = [
    [0.17, -0.15, 0.085],
    [-0.19, -0.19, 0.06],
    [0.2, 0.17, 0.05],
    [0.07, -0.21, 0.04],
  ];
  for (const [x, y, r] of stains)
    solid.tube(r, r, 0.012, C.GREASE, { at: [x, y, face], turn: [FLAT, 0, 0] });
  return solid.build();
}

// 국물 밴 컵라면 용기: 위가 넓은 흰 컵에 빨간 띠, 가장자리에 남은 면과 국물 자국
function buildCup(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.tube(0.19, 0.13, 0.36, C.CUP_BODY);
  solid.tube(0.2, 0.193, 0.035, C.CUP_BODY, { at: [0, 0.185, 0] });
  solid.tube(0.172, 0.15, 0.13, C.SAUCE, { at: [0, -0.02, 0] });
  solid.tube(0.17, 0.17, 0.02, C.SAUCE, { at: [0, 0.2, 0] });
  const noodle = new THREE.TorusGeometry(0.075, 0.026, 8, 18);
  solid.add(noodle, C.NOODLE, { at: [0.03, 0.215, 0.02], turn: [1.35, 0.2, 0] });
  const strand = new THREE.TorusGeometry(0.07, 0.022, 8, 14, Math.PI);
  solid.add(strand, C.NOODLE, { at: [0.15, 0.17, 0.09], turn: [0, 0.6, -1.4] });
  solid.ball(0.05, C.GREASE, { at: [-0.1, 0.1, 0.15], size: [1, 1.5, 0.4] });
  solid.ball(0.035, C.GREASE, { at: [0.02, -0.11, 0.145], size: [1, 1.3, 0.4] });
  return solid.build();
}

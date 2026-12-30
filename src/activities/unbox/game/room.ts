import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import {
  CARDBOARD,
  CARDBOARD_DARK,
  DOOR,
  DOOR_TRIM,
  FLOOR,
  FLOOR_DARK,
  LABEL,
  MAT,
  RUG,
  RUG_RING,
  LAMP_GLOW,
  SHADE,
  SHELF,
  SHOE_A,
  SHOE_B,
  SKY_DAY,
  SKY_DUSK,
  SKY_NIGHT,
  SKY_VIOLET,
  TAPE,
  UMBRELLA,
  WALL,
  WALL_TRIM,
} from "./palette";
import { rampColor } from "./dusk";

// 현관: 뒤에 민트 문과 신발장, 바닥에 둥근 깔개. 문 옆에 아직 안 뜯은 택배가 쌓여 있고 하나 뜯을 때마다 줄어든다.
// 문의 둥근 창으로 저녁이 온다 — 하늘이 노을로, 다 뜯으면 밤이 되고 스탠드가 켜진다

/** 뒷벽의 자리(z, m) */
const WALL_Z = -1.75;
/** 스탠드가 선 자리(x·z, m) · 갓의 높이(m) */
const LAMP_X = 0.22,
  LAMP_Z = -1.2,
  LAMP_Y = 0.98;
/** 문의 자리(x, m) · 창의 높이(m) */
const DOOR_X = -0.62,
  GLASS_Y = 1.25;
/** 세워 만든 고리·원판을 바닥이나 벽에 눕히는 돌림 */
const FLAT = [Math.PI / 2, 0, 0] as const;
/** 쌓인 택배의 자리와 크기(m): x · y(바닥에서 가운데까지) · z · 한 변 */
const PILE: readonly (readonly [number, number, number, number])[] = [
  [0.32, 0.13, -1.15, 0.26],
  [0.6, 0.12, -1.1, 0.24],
  [0.46, 0.11, -0.88, 0.22],
  [0.36, 0.36, -1.14, 0.2],
  [0.6, 0.33, -1.1, 0.18],
  [0.84, 0.1, -1.0, 0.2],
  [0.48, 0.31, -0.9, 0.17],
  [0.4, 0.54, -1.13, 0.16],
  [0.68, 0.1, -0.8, 0.19],
];

/** 현관 */
export class Room {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.6);
  private readonly pile: THREE.Mesh[] = [];
  private readonly glass = new THREE.MeshStandardMaterial({ color: "#000000", roughness: 0.4 });
  private readonly shade = new THREE.MeshStandardMaterial({
    color: SHADE,
    emissive: LAMP_GLOW,
    emissiveIntensity: 0,
    roughness: 0.6,
  });
  private readonly glow = new THREE.PointLight(LAMP_GLOW, 0, 4, 1.4);
  private readonly pane = new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24);
  private readonly cone = new THREE.CylinderGeometry(0.09, 0.17, 0.2, 20, 1, true);
  private readonly sky = [SKY_DAY, SKY_DUSK, SKY_VIOLET, SKY_NIGHT].map(
    (hex) => new THREE.Color(hex),
  );
  private readonly lamp = new THREE.Vector3(LAMP_X, LAMP_Y, LAMP_Z);

  constructor() {
    const window = new THREE.Mesh(this.pane, this.glass),
      lampshade = new THREE.Mesh(this.cone, this.shade),
      glassZ = WALL_Z + 0.08,
      glowZ = LAMP_Z + 0.3;
    window.position.set(DOOR_X, GLASS_Y, glassZ);
    window.rotation.x = Math.PI / 2;
    lampshade.position.set(LAMP_X, LAMP_Y, LAMP_Z);
    this.shade.side = THREE.DoubleSide;
    this.glow.position.set(LAMP_X, LAMP_Y, glowZ);
    this.root.add(window, lampshade, this.glow);
    this.setDusk(0, 0);
    const shell = buildShell().mesh(this.material);
    shell.castShadow = false;
    const furniture = buildFurniture().mesh(this.material);
    this.root.add(shell, furniture);
    for (const [x, y, z, size] of PILE) {
      const parcel = buildParcel(size).mesh(this.material);
      parcel.position.set(x, y, z);
      parcel.rotation.y = x * 7;
      this.pile.push(parcel);
      this.root.add(parcel);
    }
  }

  /** 아직 안 뜯고 쌓여 있는 택배의 수 */
  setWaiting(count: number) {
    this.pile.forEach((parcel, index) => {
      parcel.visible = index < count;
    });
  }

  /** 저녁이 온 만큼(level 0..1: 창밖이 낮 → 노을 → 보랏빛 → 밤)과 스탠드가 켜진 만큼(lamp 0..1) */
  setDusk(level: number, lamp: number) {
    rampColor(this.sky, level, this.glass.emissive);
    this.shade.emissiveIntensity = lamp * 2.2;
    this.glow.intensity = lamp * 7;
  }

  /** 스탠드의 갓이 있는 자리(무대) */
  get lampSpot(): THREE.Vector3 {
    return this.lamp;
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
    for (const material of [this.material, this.glass, this.shade]) material.dispose();
    this.glow.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥·벽·깔개: 그림자를 받기만 한다
function buildShell(): Solid {
  const solid = new Solid();
  solid.box([8, 0.2, 6], FLOOR, { at: [0, -0.1, 0] }, 0.01);
  for (let i = -5; i <= 5; i += 1) {
    const x = i * 0.62;
    solid.box([0.015, 0.004, 6], FLOOR_DARK, { at: [x, 0.001, 0] }, 0.001);
  }
  const wallZ = WALL_Z - 0.1,
    trimZ = WALL_Z + 0.02;
  solid.box([8, 3, 0.2], WALL, { at: [0, 1.5, wallZ] }, 0.01);
  solid.box([8, 0.14, 0.04], WALL_TRIM, { at: [0, 0.07, trimZ] }, 0.01);
  solid.tube(0.78, 0.78, 0.012, RUG, { at: [0, 0.006, 0.05] });
  solid.ring(0.66, 0.02, RUG_RING, { at: [0, 0.012, 0.05], turn: FLAT });
  return solid;
}

// 문·발판·신발장·우산꽂이
function buildFurniture(): Solid {
  const solid = new Solid(),
    doorX = DOOR_X,
    doorZ = WALL_Z + 0.03,
    panelZ = doorZ + 0.02,
    rimZ = doorZ + 0.06,
    knobX = doorX + 0.27,
    knobZ = doorZ + 0.08,
    matZ = WALL_Z + 0.36,
    // 신발장과 우산꽂이가 벽에서 떨어진 자리
    shelfZ = WALL_Z + 0.2,
    toeZ = WALL_Z + 0.27,
    standZ = WALL_Z + 0.22;
  solid.box([0.86, 1.72, 0.06], DOOR_TRIM, { at: [doorX, 0.86, doorZ] }, 0.02);
  solid.box([0.74, 1.6, 0.06], DOOR, { at: [doorX, 0.83, panelZ] }, 0.03);
  solid.ring(0.15, 0.022, DOOR_TRIM, { at: [doorX, GLASS_Y, rimZ] });
  solid.ball(0.045, UMBRELLA, { at: [knobX, 0.8, knobZ] });
  solid.box([0.7, 0.03, 0.4], MAT, { at: [doorX, 0.015, matZ] }, 0.012);
  // 신발장: 두 칸에 신발 두 켤레
  solid.box([0.78, 0.05, 0.3], SHELF, { at: [0.92, 0.62, shelfZ] }, 0.02);
  solid.box([0.78, 0.05, 0.3], SHELF, { at: [0.92, 0.3, shelfZ] }, 0.02);
  solid.box([0.05, 0.64, 0.3], SHELF, { at: [0.54, 0.32, shelfZ] }, 0.02);
  solid.box([0.05, 0.64, 0.3], SHELF, { at: [1.3, 0.32, shelfZ] }, 0.02);
  for (const [x, y, color] of [
    [0.74, 0.69, SHOE_A],
    [0.9, 0.69, SHOE_A],
    [1.02, 0.37, SHOE_B],
    [1.16, 0.37, SHOE_B],
  ] as const) {
    const toeY = y + 0.02;
    solid.box([0.1, 0.07, 0.22], color, { at: [x, y, shelfZ] }, 0.03);
    solid.ball(0.05, color, { at: [x, toeY, toeZ] });
  }
  // 우산꽂이
  solid.tube(0.11, 0.09, 0.34, RUG_RING, { at: [-1.3, 0.17, standZ] });
  solid.tube(0.02, 0.02, 0.6, UMBRELLA, { at: [-1.3, 0.5, standZ], turn: [0, 0, 0.12] });
  solid.ring(0.04, 0.014, UMBRELLA, { at: [-1.375, 0.82, standZ] });
  // 스탠드: 받침과 대(갓은 따로 — 켜지면 빛난다)
  const poleY = LAMP_Y / 2;
  solid.tube(0.1, 0.12, 0.03, SHELF, { at: [LAMP_X, 0.015, LAMP_Z] });
  solid.tube(0.014, 0.014, LAMP_Y, SHELF, { at: [LAMP_X, poleY, LAMP_Z] });
  return solid;
}

// 쌓여 있는 택배 하나: 테이프 한 줄과 운송장
function buildParcel(size: number): Solid {
  const solid = new Solid(),
    top = size / 2,
    strip = size * 0.2,
    tag = size * 0.34,
    front = size / 2;
  solid.box([size, size, size], CARDBOARD, {}, 0.015);
  solid.box([strip, 0.006, size], TAPE, { at: [0, top, 0] }, 0.002);
  solid.box([tag, tag, 0.006], LABEL, { at: [0, 0, front] }, 0.002);
  solid.box([size, 0.02, size], CARDBOARD_DARK, { at: [0, -top, 0] }, 0.005);
  return solid;
}

import * as THREE from "three";

import { BEDDING, ROOM } from "./palette";
import { pillowGeometry } from "./pillow";
import { Solid, lathe } from "./solid";
import { BED, TABLE, WALL_Z } from "./spots";

// 방에 놓인 것들의 모양. 딱딱한 것 한 덩이와 폭신한 것 한 덩이로 붙인다

/** 스탠드 갓의 가운데 */
export const LAMP_AT = new THREE.Vector3(-1.66, 1.14, -1.78);
/** 벽의 너비(m) */
export const WALL_WIDTH = 16;

type Triple = [number, number, number];

/** 눕혀 만든 원판을 벽에 세운다 */
const QUARTER = Math.PI / 2,
  UPRIGHT: Triple = [QUARTER, 0, 0];
/** 침대의 가운데와 길이(m) */
const MIDDLE = (BED.head + BED.foot) / 2,
  LENGTH = BED.foot - BED.head;

/** 딱딱한 가구: 침대 틀·협탁·스탠드 다리·시계 몸통·액자·옷장·화분 */
export function furniture(): Solid {
  const solid = new Solid();
  const { wood, woodDark, trim } = ROOM;
  // 침대 머리판과 옆판, 다리
  const board = BED.head - 0.12,
    cap = BED.head - 0.1,
    footboard = BED.foot - 0.03,
    legZ = BED.foot - 0.06;
  solid.box([2.34, 1.16, 0.16], wood, { at: [0, 0.84, board] }, 0.07);
  solid.box([2.42, 0.1, 0.24], woodDark, { at: [0, 1.4, cap] }, 0.045);
  for (const x of [-0.99, 0.99])
    solid.box([0.1, 0.2, LENGTH], wood, { at: [x, 0.38, MIDDLE] }, 0.04);
  solid.box([2.08, 0.2, 0.1], wood, { at: [0, 0.38, footboard] }, 0.04);
  for (const x of [-0.94, 0.94]) {
    const leg = new THREE.CylinderGeometry(0.06, 0.045, 0.32, 14);
    solid.add(leg, woodDark, { at: [x, 0.16, legZ] });
  }
  // 협탁
  const tableTop = TABLE.top - 0.04,
    drawerZ = TABLE.z + 0.3,
    knobZ = TABLE.z + 0.34;
  for (const x of [-TABLE.x, TABLE.x]) {
    solid.box([0.72, 0.08, 0.68], woodDark, { at: [x, tableTop, TABLE.z] }, 0.035);
    solid.box([0.64, 0.42, 0.6], wood, { at: [x, 0.36, TABLE.z] }, 0.04);
    solid.box([0.5, 0.2, 0.04], trim, { at: [x, 0.42, drawerZ] }, 0.018);
    const knob = new THREE.SphereGeometry(0.035, 14, 10);
    solid.add(knob, "#ffc94d", { at: [x, 0.42, knobZ] });
  }
  // 스탠드
  const stem = lathe([
    [0, 0],
    [0.13, 0],
    [0.13, 0.03],
    [0.035, 0.06],
    [0.028, 0.18],
    [0.075, 0.26],
    [0.028, 0.35],
    [0.02, 0.5],
  ]);
  solid.add(stem, "#35cdb2", { at: [LAMP_AT.x, TABLE.top, LAMP_AT.z] });
  // 머그와 책
  const book = TABLE.top + 0.035,
    mugY = book + 0.17;
  solid.box([0.36, 0.07, 0.26], "#ff6f52", { at: [1.6, book, -1.72], turn: [0, 0.2, 0] }, 0.015);
  solid.box(
    [0.32, 0.06, 0.24],
    "#4f6fb0",
    { at: [1.62, book + 0.065, -1.72], turn: [0, -0.1, 0] },
    0.015,
  );
  const mug = new THREE.CylinderGeometry(0.08, 0.07, 0.16, 20);
  solid.add(mug, "#fff4e3", { at: [1.6, mugY, -1.72] });
  const grip = new THREE.TorusGeometry(0.05, 0.016, 8, 16);
  solid.add(grip, "#fff4e3", { at: [1.69, mugY, -1.72] });
  // 머리판 위의 디지털시계 몸통
  solid.box([0.72, 0.34, 0.2], "#ff5a45", { at: [0, 1.54, -1.81], turn: [-0.2, 0, 0] }, 0.07);
  addFarThings(solid);
  return solid;
}

// 넓은 화면에서만 보이는 양옆: 액자, 옷장, 화분, 걸레받이
function addFarThings(solid: Solid) {
  const { wood, woodDark, trim } = ROOM;
  const skirtingZ = WALL_Z + 0.03;
  solid.box([WALL_WIDTH, 0.18, 0.06], trim, { at: [0, 0.09, skirtingZ] }, 0.02);
  const frames: readonly [Triple, Triple, string][] = [
    [[2.05, 2.75, WALL_Z + 0.04], [0.62, 0.8, 0.06], "#35cdb2"],
    [[2.75, 2.35, WALL_Z + 0.04], [0.5, 0.5, 0.06], "#ffc94d"],
    [[-2.15, 2.5, WALL_Z + 0.04], [0.56, 0.72, 0.06], "#ff8f70"],
  ];
  for (const [at, size, color] of frames) {
    const [x, y, z] = at,
      [width, height] = size;
    solid.box(size, trim, { at });
    const inner: Triple = [width - 0.12, height - 0.12, 0.03];
    const innerZ = z + 0.03;
    solid.box(inner, color, { at: [x, y, innerZ] }, 0.01);
    // 그림: 언덕 위에 뜬 해
    const radius = width * 0.17,
      sunAt: Triple = [x + width * 0.1, y + height * 0.14, z + 0.05];
    const sun = new THREE.CylinderGeometry(radius, radius, 0.01, 28);
    solid.add(sun, trim, { at: sunAt, turn: UPRIGHT });
    const hill = new THREE.CylinderGeometry(1, 1, 0.01, 28, 1, false, QUARTER, Math.PI);
    solid.add(hill, ROOM.wallStripe, {
      at: [x, y - height / 2 + 0.07, z + 0.055],
      turn: UPRIGHT,
      size: [width / 2 - 0.07, 1, height * 0.3],
    });
  }
  // 옷장
  solid.box([1.7, 3, 0.8], wood, { at: [-3.85, 1.5, -1.6] }, 0.06);
  const doors: readonly [number, number][] = [
    [-4.26, -3.98],
    [-3.44, -3.72],
  ];
  for (const [x, handle] of doors) {
    solid.box([0.74, 2.6, 0.06], woodDark, { at: [x, 1.56, -1.19] }, 0.025);
    const knob = new THREE.SphereGeometry(0.05, 14, 10);
    solid.add(knob, "#ffc94d", { at: [handle, 1.5, -1.12] });
  }
  // 화분
  const pot = lathe([
    [0, 0],
    [0.24, 0],
    [0.32, 0.46],
    [0.35, 0.48],
    [0.35, 0.56],
    [0.28, 0.56],
    [0, 0.5],
  ]);
  solid.add(pot, "#ff8f70", { at: [2.75, 0, -1.3] });
  for (let i = 0; i < 13; i += 1) {
    const angle = i * 2.4,
      lean = 0.2 + (i % 4) * 0.3,
      color = i % 2 === 0 ? "#3f9d73" : "#6cc48f";
    const leaf = new THREE.SphereGeometry(1, 14, 10);
    leaf.translate(0, 0.95, 0);
    solid.add(leaf, color, {
      at: [2.75, 0.5, -1.3],
      turn: [0, angle, lean],
      size: [0.05, 0.62 - (i % 4) * 0.07, 0.15],
    });
  }
}

/** 폭신한 것: 매트리스·깔개·슬리퍼·뒤쪽 베개 */
export function softThings(): Solid {
  const solid = new Solid();
  const mattressY = BED.top - 0.15;
  solid.box([2, 0.3, LENGTH], BEDDING.sheet, { at: [0, mattressY, MIDDLE] }, 0.09);
  // 뒤에 세워 둔 베개 둘 — 알람이 그 뒤에서 솟는다
  for (const side of [-1, 1]) {
    const color = side < 0 ? "#ff9f86" : "#7f95e0",
      cushion = pillowGeometry(0.86, 0.5, 0.26);
    solid.add(cushion, color, {
      at: [side * 0.56, BED.top + 0.24, -1.54],
      turn: [1.12, side * 0.1, 0],
    });
  }
  // 동그란 깔개: 테두리와 가운데
  const rug: readonly [number, number, string][] = [
    [1.72, 0.012, ROOM.rugEdge],
    [1.6, 0.018, ROOM.rug],
    [1.2, 0.024, ROOM.rugEdge],
    [1.13, 0.03, ROOM.rug],
  ];
  for (const [radius, top, color] of rug) {
    const disc = new THREE.CylinderGeometry(radius, radius, 0.012, 56);
    solid.add(disc, color, { at: [0, top, 1.86], size: [1, 1, 0.66] });
  }
  // 벗어 둔 슬리퍼 한 켤레 — 한 짝은 삐딱하다
  const slippers: readonly [Triple, number][] = [
    [[-0.15, 0.06, 1.98], 0.25],
    [[0.15, 0.06, 2.06], -0.6],
  ];
  for (const [at, angle] of slippers) {
    const place = { at, turn: [0, angle, 0] as Triple };
    const sole = new THREE.SphereGeometry(1, 20, 12);
    sole.scale(0.115, 0.035, 0.21);
    solid.add(sole, "#2f9c9a", place);
    const upper = new THREE.SphereGeometry(1, 20, 12);
    upper.scale(0.124, 0.09, 0.15).translate(0, 0.015, 0.068);
    solid.add(upper, "#ff7d66", place);
  }
  return solid;
}

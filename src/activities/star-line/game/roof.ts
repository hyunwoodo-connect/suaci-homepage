import * as THREE from "three";

import {
  BOWL,
  CITY,
  CITY_FAR,
  CUSHION,
  EYE,
  FLOOR,
  LAMP,
  LAMP_GLOW,
  LEAF,
  MAT,
  MAT_STRIPE,
  MOON,
  MOON_SHADE,
  TANGERINE,
  WALL,
  WALL_CAP,
  WINDOW,
} from "./palette";
import type { Rng } from "./rng";
import { seeded } from "./rng";
import { Solid, toyMaterial } from "./solid";

// 무대: 퇴근한 밤의 옥상. 초록 바닥에 돗자리 한 장, 난간 너머로 불 켜진 건물들과 졸린 달.
// 놀 때는 카메라가 하늘을 올려다봐서 난간과 건물 머리만 보이고, 끝 장면에서 카메라가 올라가면 돗자리가 드러난다

/** 난간: 앞쪽 벽의 자리(z)와 높이(m) — 고양이가 이 위에 앉는다 */
export const WALL_Z = -2.6,
  WALL_TOP = 0.78;
/** 돗자리의 가운데(사람이 앉는 자리) */
export const MAT_AT = new THREE.Vector3(0, 0, 0.35);

/** 뒤의 잔별 수 */
const DUST = 140;
/** 건물 줄: 깊이·좌우로 뻗는 거리·지붕 높이의 범위·색 */
const CITY_ROWS = [
  { z: -16, reach: 9, low: 1.4, high: 3.3, color: CITY_FAR },
  { z: -10, reach: 6, low: 0.3, high: 1.7, color: CITY },
] as const;

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.Material> | THREE.Points;

/** 옥상 */
export class Roof {
  readonly root = new THREE.Group();
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly parts: Part[];
  private time = 0;

  constructor() {
    const rng = seeded(8);
    const floor = buildFloor(),
      props = buildProps(),
      city = buildCity(rng),
      windows = buildWindows(rng),
      moon = buildMoon(),
      dust = buildDust(rng);
    floor.castShadow = false;
    for (const far of [city, moon]) {
      far.castShadow = false;
      far.receiveShadow = false;
    }
    const glowShape = new THREE.SphereGeometry(0.085, 14, 10),
      glowLook = new THREE.MeshBasicMaterial({ color: LAMP_GLOW });
    this.glow = new THREE.Mesh(glowShape, glowLook);
    this.glow.position.set(1.3, WALL_TOP + 0.2, WALL_Z);
    const warm = new THREE.PointLight(LAMP_GLOW, 2.2, 5, 1.6);
    warm.position.set(0.9, 0.9, -1.2);
    this.parts = [floor, props, city, windows, moon, dust, this.glow];
    this.root.add(...this.parts, warm);
  }

  /** 한 프레임: 초롱불이 살짝 일렁인다 */
  update(dt: number) {
    this.time += dt;
    const phase = this.time * 5.3,
      flicker = 1 + Math.sin(phase) * 0.06;
    this.glow.scale.setScalar(flicker);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    for (const part of this.parts) {
      part.geometry.dispose();
      const { material } = part;
      if (!Array.isArray(material)) material.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥과 난간
function buildFloor(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  solid.box([14, 0.4, 12], FLOOR, { at: [0, -0.2, 0] }, 0.02);
  const middle = WALL_TOP / 2,
    cap = WALL_TOP + 0.03;
  solid.box([14, WALL_TOP, 0.3], WALL, { at: [0, middle, WALL_Z] }, 0.03);
  solid.box([14, 0.08, 0.42], WALL_CAP, { at: [0, cap, WALL_Z] }, 0.03);
  const matte = toyMaterial(0.7);
  return solid.mesh(matte);
}

// 돗자리·방석·귤 그릇·초롱
function buildProps(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  const { x, z } = MAT_AT;
  solid.box([2.3, 0.04, 1.7], MAT, { at: [x, 0.02, z] }, 0.02);
  for (let i = -2; i <= 2; i += 1) {
    const stripeX = x + i * 0.46;
    solid.box([0.14, 0.045, 1.7], MAT_STRIPE, { at: [stripeX, 0.022, z] }, 0.015);
  }
  const cushionX = x + 0.15,
    cushionZ = z + 0.62;
  solid.box([0.5, 0.12, 0.36], CUSHION, { at: [cushionX, 0.1, cushionZ] }, 0.06);
  const bowlX = x - 0.78,
    bowlZ = z - 0.5;
  solid.tube(0.17, 0.11, 0.09, BOWL, { at: [bowlX, 0.085, bowlZ] });
  const fruit: readonly (readonly [number, number, number])[] = [
    [-0.06, 0.16, 0.03],
    [0.06, 0.16, -0.02],
    [0, 0.16, -0.08],
    [0.01, 0.23, -0.02],
  ];
  for (const [dx, y, dz] of fruit) {
    const fruitX = bowlX + dx,
      fruitZ = bowlZ + dz;
    solid.ball(0.062, TANGERINE, { at: [fruitX, y, fruitZ] });
  }
  solid.ball(0.02, LEAF, { at: [bowlX, 0.295, bowlZ] });
  // 난간 위의 초롱: 받침과 지붕(불빛은 따로 빛난다)
  const base = WALL_TOP + 0.09,
    hat = WALL_TOP + 0.33;
  solid.tube(0.07, 0.09, 0.05, LAMP, { at: [1.3, base, WALL_Z] });
  solid.tube(0.03, 0.1, 0.07, LAMP, { at: [1.3, hat, WALL_Z] });
  const gloss = toyMaterial(0.45);
  return solid.mesh(gloss);
}

// 난간 너머의 건물들: 가까운 줄과 먼 줄
function buildCity(rng: Rng): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  for (const row of CITY_ROWS)
    for (let x = -row.reach; x < row.reach;) {
      const width = 1.1 + rng() * 1.5,
        top = row.low + rng() * (row.high - row.low),
        height = top + 8,
        middle = top - height / 2,
        center = x + width / 2;
      solid.box([width, height, 1.2], row.color, { at: [center, middle, row.z] }, 0.06);
      x += width + 0.12;
    }
  const matte = toyMaterial(0.85);
  return solid.mesh(matte);
}

// 켜진 창: 건물 앞면에 흩뿌린 작은 불빛(스스로 빛난다)
function buildWindows(rng: Rng): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  for (const row of CITY_ROWS)
    for (let i = 0; i < 70; i += 1) {
      const x = (rng() * 2 - 1) * row.reach,
        y = row.low - 0.25 - rng() * 2.2,
        z = row.z + 0.62;
      solid.box([0.16, 0.2, 0.02], WINDOW, { at: [x, y, z] }, 0.005);
    }
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mesh = solid.mesh(lit);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// 졸린 달: 건물 머리 위에 낮게 걸려 있다
function buildMoon(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  solid.ball(1.5, MOON, {});
  solid.ball(0.36, MOON_SHADE, { at: [-0.6, 0.55, 1.2] });
  solid.ball(0.22, MOON_SHADE, { at: [0.75, -0.5, 1.15] });
  // 감은 눈
  solid.box([0.4, 0.07, 0.08], EYE, { at: [-0.42, 0.05, 1.42], turn: [0, 0, 0.18] }, 0.03);
  solid.box([0.4, 0.07, 0.08], EYE, { at: [0.42, 0.05, 1.42], turn: [0, 0, -0.18] }, 0.03);
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mesh = solid.mesh(lit);
  mesh.position.set(-4.4, 3.3, -24);
  mesh.rotation.y = 0.12;
  return mesh;
}

// 뒤의 잔별: 손이 닿지 않는 먼 하늘의 점들
function buildDust(rng: Rng): THREE.Points {
  const spots = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i += 1) {
    const side = (rng() * 2 - 1) * 0.75,
      lift = 0.08 + rng() * 1.1,
      far = 46;
    spots[i * 3] = Math.sin(side) * Math.cos(lift) * far;
    spots[i * 3 + 1] = Math.sin(lift) * far;
    spots[i * 3 + 2] = -Math.cos(side) * Math.cos(lift) * far;
  }
  const geometry = new THREE.BufferGeometry(),
    attribute = new THREE.BufferAttribute(spots, 3);
  geometry.setAttribute("position", attribute);
  const look = new THREE.PointsMaterial({
    color: "#dfe6ff",
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.75,
  });
  return new THREE.Points(geometry, look);
}

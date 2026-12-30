import * as THREE from "three";

import {
  BOWL,
  CITY,
  CITY_FAR,
  CUSHION,
  FLOOR,
  LAMP_GLOW,
  LEAF,
  MAT,
  MAT_STRIPE,
  TANGERINE,
  WALL,
  WALL_CAP,
  WINDOW,
} from "./palette";
import { ease } from "@/lib/avatar/motion";
import { seeded } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { disposeModel, fitModel, glowModel } from "./models";

// 무대: 퇴근한 밤의 옥상. 초록 바닥에 돗자리 한 장, 난간 너머로 불 켜진 건물들과 졸린 달.
// 놀 때는 카메라가 하늘을 올려다봐서 난간과 건물 머리만 보이고, 끝 장면에서 카메라가 올라가면 돗자리가 드러난다

/** 난간: 앞쪽 벽의 자리(z)와 높이(m) — 고양이가 이 위에 앉는다 */
export const WALL_Z = -2.6,
  WALL_TOP = 0.78;
/** 돗자리의 가운데(사람이 앉는 자리) */
export const MAT_AT = new THREE.Vector3(0, 0, 0.35);

/** 사람이 앉는 자리: 세로 화면은 돗자리의 오른쪽(다리를 화면 왼쪽으로 뻗는다), 눕힌 화면은 그만큼 왼쪽(별이 뜨는 오른쪽을 본다) */
const SEAT_X = MAT_AT.x + 0.3;
/** 앉는 자리 */
export const SEAT = new THREE.Vector3(SEAT_X, 0.04, MAT_AT.z);
/** 눕힌 화면에서 앉는 자리가 옆으로 옮겨 가는 거리(m) */
export const SEAT_WIDE_SHIFT = -0.6;

/** 달: 하늘의 겹에서 별보다 이만큼(px) 뒤에 건다 · 돌린 각 */
const MOON_BEHIND = -40,
  MOON_TURN = -Math.PI / 2;
/** 천문대: 크기(m)·자리(건너편 옥상)·돌린 각 */
const DOME_SIZE = 2.1,
  DOME_AT = new THREE.Vector3(3.3, 0.5, -9.3),
  DOME_TURN = 0;
/** 뒤의 잔별 수 */
const DUST = 140;
/** 건물 줄: 깊이·좌우로 뻗는 거리·지붕 높이의 범위·색 */
const CITY_ROWS = [
  { z: -16, reach: 9, low: 1, high: 2.3, color: CITY_FAR },
  { z: -10, reach: 6, low: 0.3, high: 1.7, color: CITY },
] as const;

/** 끝 장면에서 바닥과 난간에 곱하는 색: 평소 · 밤하늘(짙은 남색) */
const DAY_TINT = new THREE.Color("#ffffff"),
  NIGHT_TINT = new THREE.Color("#2a2f8c");
/** 끝 장면에 바닥에 깔리는 별빛의 수 */
const GLITTER = 220;

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.Material> | THREE.Points;

/** 옥상 */
export class Roof {
  readonly root = new THREE.Group();
  private readonly parts: Part[];
  private readonly models: THREE.Group[] = [];
  private moon: THREE.Group | null = null;
  /** 달의 자리와 지름(x, y, 지름)과 가려는 값 */
  private readonly moonAt = new THREE.Vector3();
  private readonly moonGoal = new THREE.Vector3(0, 0, 1);
  private time = 0;
  /** 바닥이 밤하늘로 물든 정도(0..1) */
  private night = 0;
  private readonly floorLook: THREE.MeshStandardMaterial;
  private readonly glitterLook: THREE.PointsMaterial;

  constructor() {
    const rng = seeded(8);
    const floor = buildFloor(),
      glitter = buildGlitter(rng),
      props = buildProps(),
      city = buildCity(rng),
      windows = buildWindows(rng),
      dust = buildDust(rng);
    floor.castShadow = false;
    city.castShadow = false;
    city.receiveShadow = false;
    // 돗자리 둘레의 따뜻한 빛(휴대폰 불빛쯤)
    const warm = new THREE.PointLight(LAMP_GLOW, 2.2, 5, 1.6);
    warm.position.set(0.9, 0.9, -1.2);
    this.floorLook = floor.material;
    this.glitterLook = glitter.material;
    this.parts = [floor, props, city, windows, dust, glitter];
    this.root.add(...this.parts, warm);
  }

  /** 받은 천문대를 건너편 옥상에 놓는다 */
  placeDome(scene: THREE.Object3D) {
    const model = fitModel(scene, DOME_SIZE, "bottom");
    glowModel(model, 0.3);
    model.position.copy(DOME_AT);
    model.rotation.y = DOME_TURN;
    this.models.push(model);
    this.root.add(model);
  }

  /** 달에서 자는 토끼는 하늘의 겹(layer)에 건다 — 화면이 서든 눕든, 끝 장면에서도 정한 자리에 보인다 */
  hangMoon(scene: THREE.Object3D, layer: THREE.Object3D) {
    const model = fitModel(scene, 1, "center");
    glowModel(model, 0.6);
    model.rotation.y = MOON_TURN;
    this.moon = model;
    this.models.push(model);
    layer.add(model);
  }

  /** 달의 자리(화면 가운데에서 잰 px, 오른쪽·위가 +)와 지름(px) */
  moveMoon(right: number, up: number, size: number) {
    this.moonGoal.set(right, up, size);
  }

  /** 한 프레임: 달이 숨 쉬듯 까딱인다. isNight: 끝 장면 — 바닥이 짙은 남색으로 가라앉고 별빛이 깔린다 */
  update(dt: number, isNight: boolean) {
    this.time += dt;
    this.night += (Number(isNight) - this.night) * ease(2.6, dt);
    this.floorLook.color.copy(DAY_TINT).lerp(NIGHT_TINT, this.night);
    const beat = this.time * 3.1,
      twinkle = 0.85 + 0.15 * Math.sin(beat);
    this.glitterLook.opacity = this.night * twinkle;
    if (!this.moon) return;
    const sway = this.time * 0.9;
    this.moon.rotation.z = Math.sin(sway) * 0.07;
    // 달은 정한 자리로 스르르 옮겨 간다(처음에는 바로 간다)
    const { moonAt, moonGoal } = this,
      pull = moonAt.z === 0 ? 1 : ease(5, dt);
    moonAt.lerp(moonGoal, pull);
    this.moon.position.set(moonAt.x, moonAt.y, MOON_BEHIND);
    this.moon.scale.setScalar(moonAt.z);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    for (const model of this.models) disposeModel(model);
    for (const part of this.parts) {
      part.geometry.dispose();
      const { material } = part;
      if (!Array.isArray(material)) material.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥과 난간
function buildFloor(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const solid = new Solid();
  solid.box([14, 0.4, 12], FLOOR, { at: [0, -0.2, 0] }, 0.02);
  const middle = WALL_TOP / 2,
    cap = WALL_TOP + 0.03;
  solid.box([14, WALL_TOP, 0.3], WALL, { at: [0, middle, WALL_Z] }, 0.03);
  solid.box([14, 0.08, 0.42], WALL_CAP, { at: [0, cap, WALL_Z] }, 0.03);
  const matte = toyMaterial(0.7),
    { geometry } = solid.mesh(matte),
    mesh = new THREE.Mesh(geometry, matte);
  mesh.receiveShadow = true;
  return mesh;
}

// 끝 장면의 별빛: 누운 사람 둘레의 바닥에 깔린다(평소에는 안 보인다)
function buildGlitter(rng: Rng): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const length = GLITTER * 3,
    spots = new Float32Array(length);
  for (let i = 0; i < GLITTER; i += 1) {
    spots[i * 3] = (rng() * 2 - 1) * 4.5;
    spots[i * 3 + 1] = 0.03;
    spots[i * 3 + 2] = (rng() * 2 - 1) * 3.4;
  }
  const geometry = new THREE.BufferGeometry(),
    attribute = new THREE.BufferAttribute(spots, 3);
  geometry.setAttribute("position", attribute);
  const look = new THREE.PointsMaterial({
    color: "#fff6a8",
    size: 3.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  return new THREE.Points(geometry, look);
}

// 돗자리·방석·귤 그릇
function buildProps(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  const { x, z } = MAT_AT;
  solid.box([2.3, 0.04, 1.7], MAT, { at: [x, 0.02, z] }, 0.02);
  for (let i = -2; i <= 2; i += 1) {
    const stripeX = x + i * 0.46;
    solid.box([0.14, 0.045, 1.7], MAT_STRIPE, { at: [stripeX, 0.022, z] }, 0.015);
  }
  // 방석은 서 있는 발 옆에 둔다(발밑에 두면 신발과 겹친다)
  const cushionX = x - 0.78,
    cushionZ = z + 0.3;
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
  // 천문대가 올라앉은 옥상
  const roofTop = DOME_AT.y,
    roofMiddle = roofTop - 4;
  solid.box([3.4, 8, 1.6], CITY, { at: [DOME_AT.x, roofMiddle, DOME_AT.z] }, 0.06);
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

// 뒤의 잔별: 손이 닿지 않는 먼 하늘의 점들
function buildDust(rng: Rng): THREE.Points {
  const length = DUST * 3,
    spots = new Float32Array(length);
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

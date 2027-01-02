import * as THREE from "three";

import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";

import { ease } from "@/lib/avatar/motion";

import {
  CHEST,
  CUSHION,
  CUSHION_BUTTON,
  FLOOR,
  FLOOR_SEAM,
  LAMP,
  LAMP_POST,
  RUG,
  PLANT,
  PLANT_POT,
  RUG_EDGE,
  SKY_LOW,
  SKY_TOP,
  SOFA,
  SOFA_SEAT,
  SUNSET,
  TRIM,
  WALL,
} from "./palette";

// 빨래를 걷는 저녁의 거실: 노을 든 창, 민트 러그, 긴 소파, 빨래 바구니. 러그 위에 양말이 흩어지고, 뒷줄에 내가 서고 바구니와 서랍장이 놓인다.
// 바구니는 받은 모델이고 서랍장은 dresser 가 따로 그린다(움직인다)

/** 내가 서서 구경하는 자리(러그 뒤, 소파 앞 — 화면 쪽을 본다). 양말이 흩어지는 바닥을 가리지 않는다 */
export const HOME = new THREE.Vector3(-0.78, 0, -1.02);
/** 빨래 바구니가 놓인 자리와 양말이 쏟아져 나오는 자리(바구니 위) */
export const BASKET_AT = new THREE.Vector3(0.1, 0, -1.08),
  BASKET_MOUTH = new THREE.Vector3(0.1, 0.8, -0.9);
/** 소파가 놓인 자리(바닥 가운데)와 길이 — 다리를 뻗고 누울 만큼 길다. 팔걸이는 오른쪽 끝에만 있다(베개가 된다) */
const SOFA_AT = new THREE.Vector3(-0.98, 0, -2.12),
  SOFA_LONG = 2.1;
/** 소파의 앉는 면의 높이(m) */
const SEAT_HIGH = 0.5;
/** 소파에 누울 때 발이 놓이는 자리 — 머리는 오른쪽 쿠션에 얹힌다 */
export const SOFA_REST = new THREE.Vector3(-1.86, SEAT_HIGH, -1.94);
/** 바구니의 높이(m), 쏟을 때 앞으로 기우는 각(라디안) */
const BASKET_HEIGHT = 0.72,
  BASKET_TIP = 0.7;
const QUARTER_TURN = Math.PI / 2,
  FULL_TURN = Math.PI * 2;

/** 방 */
export class Room {
  readonly root = new THREE.Group();
  private readonly solid: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly rug: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly floor: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly sky: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly sofa: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** PC 화면에서만 보이는 방의 양옆 */
  private readonly sides: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** 빨래 바구니(양말을 쏟을 때 앞으로 기운다) */
  private readonly basket = new THREE.Group();
  /** 바구니가 기운 정도(0..1, 쏟으면 1 이 되었다가 잦아든다) */
  private tip = 0;

  constructor() {
    this.floor = buildFloor();
    this.solid = buildFurniture();
    this.rug = buildRug();
    this.sky = buildSky();
    this.sofa = buildSofa();
    this.sides = buildSides();
    this.sofa.position.copy(SOFA_AT);
    this.basket.position.copy(BASKET_AT);
    this.root.add(this.floor, this.solid, this.rug, this.sky, this.sofa, this.sides, this.basket);
  }

  /** 넓은 화면에서는 러그 양옆의 빈 마루를 살림으로 채운다 */
  widen(isPc: boolean) {
    this.sides.visible = isPc;
  }

  /** 받은 바구니를 제자리에 놓는다 */
  furnish(basket: THREE.Group) {
    const scale = BASKET_HEIGHT / sizeOf(basket).y;
    stand(basket, scale);
    basket.rotation.y = 0.5;
    this.basket.add(basket);
  }

  /** 바구니가 앞으로 기울며 양말을 쏟는다 */
  pour() {
    this.tip = 1;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.tip *= 1 - ease(3.2, dt);
    this.basket.rotation.x = this.tip * BASKET_TIP;
  }

  /** 창밖이 저문 정도(0 = 노을, 1 = 밤) */
  darken(night: number) {
    this.sky.material.color.lerpColors(SKY_DAY, SKY_NIGHT, night);
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.floor, this.solid, this.rug, this.sky, this.sofa, this.sides]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.sky.material.map?.dispose();
    this.basket.traverse((part) => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      mesh.geometry?.dispose();
      mesh.material?.map?.dispose();
      mesh.material?.dispose();
    });
  }
}

/* ─── 내부 ─────────────────────────── */

type Built = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

const BOX = new THREE.Box3();

function sizeOf(model: THREE.Object3D): THREE.Vector3 {
  const size = new THREE.Vector3();
  return BOX.setFromObject(model).getSize(size);
}

// 받은 모델을 그 배율로 키워, 밑이 바닥에 닿고 가운데가 원점에 오게 세운다. 그림자도 켠다
function stand(model: THREE.Object3D, scale: number) {
  const middle = new THREE.Vector3();
  BOX.setFromObject(model).getCenter(middle);
  model.position.set(-middle.x, -BOX.min.y, -middle.z).multiplyScalar(scale);
  model.scale.setScalar(scale);
  model.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
    const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (material) material.envMapIntensity = 0.45;
  });
}

function buildFloor(): Built {
  const solid = new Solid();
  solid.box([22, 0.2, 9], FLOOR, { at: [-3, -0.1, 1.4] }, 0.01);
  // 마룻널의 이음매
  for (let x = -13.5; x < 7; x += 0.9)
    solid.box([0.025, 0.012, 9], FLOOR_SEAM, { at: [x, 0, 1.4] }, 0.004);
  const matte = toyMaterial(0.7),
    mesh = solid.mesh(matte);
  mesh.castShadow = false;
  return mesh;
}

// 모서리가 둥근 납작한 판(러그)
function roundedSlab(width: number, depth: number, radius: number, height: number) {
  const shape = new THREE.Shape(),
    halfWidth = width / 2,
    halfDepth = depth / 2;
  // 네 모서리를 돌며 둥글린다
  const left = -halfWidth,
    right = halfWidth,
    back = -halfDepth,
    front = halfDepth,
    innerLeft = left + radius,
    innerRight = right - radius,
    innerBack = back + radius,
    innerFront = front - radius;
  shape.moveTo(innerLeft, back);
  shape.lineTo(innerRight, back);
  shape.quadraticCurveTo(right, back, right, innerBack);
  shape.lineTo(right, innerFront);
  shape.quadraticCurveTo(right, front, innerRight, front);
  shape.lineTo(innerLeft, front);
  shape.quadraticCurveTo(left, front, left, innerFront);
  shape.lineTo(left, innerBack);
  shape.quadraticCurveTo(left, back, innerLeft, back);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geometry.rotateX(-QUARTER_TURN);
  return geometry;
}

function buildRug(): Built {
  const solid = new Solid(),
    edge = roundedSlab(2.9, 4.5, 0.5, 0.02),
    pile = roundedSlab(2.66, 4.26, 0.42, 0.035);
  solid.add(edge, RUG_EDGE, { at: [0, 0, 0.9] });
  solid.add(pile, RUG, { at: [0, 0, 0.9] });
  const fuzzy = toyMaterial(0.95),
    mesh = solid.mesh(fuzzy);
  mesh.castShadow = false;
  return mesh;
}

// 벽과 스탠드를 한 덩이로
function buildFurniture(): Built {
  const solid = new Solid();
  addWall(solid);
  addCorner(solid);
  const matte = toyMaterial(0.55);
  return solid.mesh(matte);
}

function addWall(solid: Solid) {
  solid.box([22, 5, 0.2], WALL, { at: [-3, 2.5, -2.72] }, 0.01);
  solid.box([22, 0.16, 0.06], TRIM, { at: [-3, 0.08, -2.59] }, 0.02);
  // 창틀과 창살
  const z = -2.58;
  solid.box([1.86, 0.09, 0.1], TRIM, { at: [-0.55, 2.38, z] }, 0.03);
  solid.box([1.98, 0.11, 0.16], TRIM, { at: [-0.55, 1.06, -2.56] }, 0.03);
  solid.box([0.09, 1.4, 0.1], TRIM, { at: [-1.45, 1.72, z] }, 0.03);
  solid.box([0.09, 1.4, 0.1], TRIM, { at: [0.35, 1.72, z] }, 0.03);
  solid.box([0.05, 1.3, 0.06], TRIM, { at: [-0.55, 1.72, z] }, 0.02);
}

// 방구석: 스탠드(화면 가장자리를 채운다)
function addCorner(solid: Solid) {
  const lampX = 2.05,
    lampZ = -2.15;
  solid.tube(0.17, 0.2, 0.05, LAMP_POST, { at: [lampX, 0.025, lampZ] });
  solid.tube(0.022, 0.022, 1.3, LAMP_POST, { at: [lampX, 0.68, lampZ] });
  solid.tube(0.16, 0.27, 0.32, LAMP, { at: [lampX, 1.42, lampZ] });
}

// 연보라 긴 소파: 몸·등받이·긴 방석, 오른쪽 끝에만 팔걸이와 분홍 쿠션(누우면 베개), 왼쪽 끝은 트여 발을 뻗는다
function buildSofa(): Built {
  const solid = new Solid(),
    half = SOFA_LONG / 2,
    armX = half - 0.11,
    seatLong = SOFA_LONG - 0.3,
    seatY = SEAT_HIGH - 0.09;
  solid.box([SOFA_LONG, 0.34, 0.9], SOFA, { at: [0, 0.23, 0] }, 0.06);
  solid.box([SOFA_LONG, 0.8, 0.26], SOFA, { at: [0, 0.6, -0.36] }, 0.09);
  solid.box([0.22, 0.62, 0.92], SOFA, { at: [armX, 0.42, 0] }, 0.09);
  solid.box([seatLong, 0.18, 0.66], SOFA_SEAT, { at: [-0.12, seatY, 0.08] }, 0.07);
  const cushionX = half - 0.36,
    buttonX = half - 0.47;
  solid.ball(0.2, CUSHION, { at: [cushionX, 0.72, -0.12], size: [0.6, 0.9, 1] });
  solid.ball(0.035, CUSHION_BUTTON, { at: [buttonX, 0.72, -0.12] });
  for (const x of [-half + 0.2, half - 0.2])
    solid.tube(0.05, 0.04, 0.08, TRIM, { at: [x, 0.04, 0.3] });
  const fuzzy = toyMaterial(0.9);
  return solid.mesh(fuzzy);
}

// 러그 양옆의 살림(PC): 왼쪽은 책장·화분·앉은뱅이 방석, 오른쪽은 화분·갠 빨래를 쌓은 상자·실내화. 러그와 떨어져 있어 양말로 보이지 않는다
function buildSides(): Built {
  const solid = new Solid();
  addShelf(solid, -4);
  addPlant(solid, -2.72, -2.15, 1);
  addPlant(solid, 3.05, -2.05, 1.25);
  solid.tube(0.55, 0.6, 0.3, SOFA, { at: [-3.2, 0.17, 0.5] });
  solid.tube(0.46, 0.55, 0.08, SOFA_SEAT, { at: [-3.2, 0.35, 0.5] });
  solid.box([0.5, 0.05, 0.36], CHEST, { at: [-3.15, 0.42, 0.5], turn: [0, 0.4, 0] }, 0.02);
  // 갠 빨래 상자
  solid.box([1, 0.42, 0.72], LAMP, { at: [3.3, 0.22, 0.35], turn: [0, -0.25, 0] }, 0.05);
  const folded = [CUSHION, TRIM, CHEST, SOFA];
  folded.forEach((color, i) => {
    const y = 0.48 + i * 0.1;
    solid.box([0.74, 0.1, 0.5], color, { at: [3.3, y, 0.35], turn: [0, -0.25, 0] }, 0.04);
  });
  const matte = toyMaterial(0.7);
  return solid.mesh(matte);
}

function addShelf(solid: Solid, x: number) {
  solid.box([1.5, 0.95, 0.42], SOFA_SEAT, { at: [x, 0.5, -2.3] }, 0.04);
  for (const y of [0.3, 0.72])
    solid.box([1.36, 0.34, 0.04], FLOOR_SEAM, { at: [x, y, -2.1] }, 0.01);
  const books = [CUSHION, CHEST, LAMP, PLANT, SOFA, PLANT_POT];
  books.forEach((color, i) => {
    const low = x - 0.58 + i * 0.13,
      high = x + 0.58 - i * 0.13;
    solid.box([0.11, 0.28, 0.1], color, { at: [low, 0.28, -2.07] }, 0.01);
    solid.box([0.11, 0.26, 0.1], color, { at: [high, 0.69, -2.07] }, 0.01);
  });
  const side = x + 0.4;
  solid.ball(0.16, CUSHION, { at: [side, 1.12, -2.3] });
}

function addPlant(solid: Solid, x: number, z: number, scale: number) {
  const pot = 0.34 * scale,
    low = pot + 0.24 * scale,
    high = pot + 0.56 * scale,
    rim = 0.24 * scale,
    foot = 0.17 * scale,
    middle = pot / 2,
    bush = 0.34 * scale,
    tuft = 0.25 * scale,
    leaning = x + 0.12 * scale;
  solid.tube(rim, foot, pot, PLANT_POT, { at: [x, middle, z] });
  solid.ball(bush, PLANT, { at: [x, low, z] });
  solid.ball(tuft, PLANT, { at: [leaning, high, z] });
}

/** 창밖 그림에 곱하는 색: 노을 그대로 · 밤 */
const SKY_DAY = new THREE.Color(0xffffff),
  SKY_NIGHT = new THREE.Color(0x3d3a8c);

// 창밖: 보랏빛에서 살구빛으로 지는 하늘과 낮은 해
function buildSky(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const map = drawTexture(64, 64, (pen) => {
    const fade = pen.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, SKY_TOP);
    fade.addColorStop(0.8, SKY_LOW);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
    pen.fillStyle = SUNSET;
    pen.beginPath();
    pen.arc(44, 46, 9, 0, FULL_TURN);
    pen.fill();
  });
  const pane = new THREE.PlaneGeometry(1.8, 1.3),
    glow = new THREE.MeshBasicMaterial({ map }),
    mesh = new THREE.Mesh(pane, glow);
  mesh.position.set(-0.55, 1.72, -2.608);
  return mesh;
}

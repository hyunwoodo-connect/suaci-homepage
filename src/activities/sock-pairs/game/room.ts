import * as THREE from "three";

import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";

import {
  CUSHION,
  FLOOR,
  FLOOR_SEAM,
  LAMP,
  LAMP_POST,
  QUILT,
  QUILT_DOT,
  RUG,
  RUG_EDGE,
  SKY_LOW,
  SKY_TOP,
  SUNSET,
  TRIM,
  WALL,
} from "./palette";

// 빨래를 걷는 저녁의 거실: 노을 든 창, 민트 러그, 빨래 바구니. 침대는 벽을 따라 한참 왼쪽(화면 밖)의 내 방에 있고 끝 장면에만 보인다.
// 침대와 바구니는 받은 모델이고, 서랍장은 dresser 가, 건조대·소파·화분은 nooks 가 따로 그린다(움직인다)

/** 내가 서서 둘러보는 자리(러그 한가운데, 화면 쪽을 본다) — 뒤의 숨을 곳들을 머리로 가리지 않게 가운데 줄은 비워 둔다 */
export const HOME = new THREE.Vector3(0, 0, 0.8);
/** 빨래 바구니가 놓인 자리 */
export const BASKET_AT = new THREE.Vector3(-0.92, 0, 1.15);
/** 침대가 놓인 자리(바닥 가운데) — 베개는 오른쪽(+x) 끝에 있다 */
export const BED_AT = new THREE.Vector3(-5.4, 0, -1.9);
/** 누웠을 때 엉덩이가 오는 자리(높이는 구름 요의 윗면) */
export const BED_REST = new THREE.Vector3(-5.5, 0.75, -1.9);
/** 침대의 길이(내 키보다 길다)와 바구니의 높이(m) */
const BED_LENGTH = 2.5,
  BASKET_HEIGHT = 0.72;
const QUARTER_TURN = Math.PI / 2,
  FULL_TURN = Math.PI * 2;

/** 방 */
export class Room {
  readonly root = new THREE.Group();
  private readonly solid: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly rug: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly floor: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly sky: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly props = new THREE.Group();
  /** 침대(끝 장면에만 보인다)와 누우면 덮는 이불 */
  private readonly bed = new THREE.Group();
  private readonly blanket: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** 빨래 바구니(뒤질 때 번쩍 들린다) */
  readonly basket = new THREE.Group();

  constructor() {
    this.floor = buildFloor();
    this.solid = buildFurniture();
    this.rug = buildRug();
    this.sky = buildSky();
    this.blanket = buildBlanket();
    this.blanket.position.copy(BED_REST);
    this.blanket.visible = false;
    this.root.add(this.floor, this.solid, this.rug, this.sky, this.props, this.blanket);
  }

  /** 받은 침대와 바구니를 제자리에 놓는다 */
  furnish(bed: THREE.Group, basket: THREE.Group) {
    const bedSize = sizeOf(bed),
      bedScale = BED_LENGTH / bedSize.z;
    stand(bed, bedScale);
    // 모델은 앞뒤(z)로 길다 — 벽을 따라 옆으로 눕힌다
    const bedHolder = new THREE.Group();
    bedHolder.rotation.y = QUARTER_TURN;
    bedHolder.position.copy(BED_AT);
    bedHolder.add(bed);
    const basketScale = BASKET_HEIGHT / sizeOf(basket).y;
    stand(basket, basketScale);
    basket.rotation.y = 0.5;
    this.basket.position.copy(BASKET_AT);
    this.basket.add(basket);
    this.bed.add(bedHolder);
    this.props.add(this.bed, this.basket);
  }

  /** 창밖이 저문 정도(0 = 노을, 1 = 밤) */
  darken(night: number) {
    this.sky.material.color.lerpColors(SKY_DAY, SKY_NIGHT, night);
  }

  /** 침대를 보인다(끝 장면) */
  showBed(isShown: boolean) {
    this.bed.visible = isShown;
  }

  /** 이불을 덮는다(새 판이면 걷는다) */
  tuckIn(isTucked: boolean) {
    this.blanket.visible = isTucked;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.floor, this.solid, this.rug, this.sky, this.blanket]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.sky.material.map?.dispose();
    this.props.traverse((part) => {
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
    edge = roundedSlab(2.9, 3.5, 0.5, 0.02),
    pile = roundedSlab(2.66, 3.26, 0.42, 0.035);
  solid.add(edge, RUG_EDGE, { at: [0, 0, 0.45] });
  solid.add(pile, RUG, { at: [0, 0, 0.45] });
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

// 덮는 이불: 발치부터 어깨까지 불룩하게(머리는 오른쪽 베개에 나와 있다)
function buildBlanket(): Built {
  const solid = new Solid();
  solid.ball(0.5, QUILT, { at: [-0.38, 0.02, 0.04], size: [1.55, 0.9, 1.08] });
  for (const [x, z] of [
    [-0.8, 0.2],
    [-0.3, 0.36],
    [0.1, 0.12],
    [-0.5, -0.1],
  ])
    solid.ball(0.07, QUILT_DOT, { at: [x, 0.43, z], size: [1, 0.3, 1] });
  solid.ball(0.09, CUSHION, { at: [0.12, 0.36, 0.3], size: [1, 0.3, 1] });
  const fuzzy = toyMaterial(0.92);
  return solid.mesh(fuzzy);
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

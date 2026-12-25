import * as THREE from "three";

import { GROUND_Y } from "./crateView";
import type { FruitView } from "./fruitView";
import {
  AWNING_CREAM,
  AWNING_RED,
  DUSK_LOW,
  DUSK_MIDDLE,
  DUSK_TOP,
  IRON,
  PAVEMENT,
  SUN,
  WOOD,
  WOOD_GRAIN,
  WOOD_INSIDE,
} from "./palette";
import type { PriceTag } from "./priceTag";
import { createPriceTag, disposeTag } from "./priceTag";
import type { Plank } from "./timber";
import { disposeTimber, joinPlanks, timberMaterial } from "./timber";

// 해 질 녘 과일 가게 앞: 노을 진 벽, 줄무늬 차양, 그네가 매달린 쇠줄, 넓은 화면에서 양옆에 보이는 진열대

/** 그네 도르래가 구르는 줄의 높이(m)·차양이 내려온 끝의 높이 */
export const RAIL_Y = 4.86;
const VALANCE_Y = 5.06;
const WALL_Z = -2.1;

/** 가게 앞 */
export class Shop {
  readonly root = new THREE.Group();
  private readonly shelves = new THREE.Group();
  private readonly timber = timberMaterial();
  private readonly tags: PriceTag[] = [];
  private readonly piles: THREE.InstancedMesh[] = [];
  private readonly solids: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];

  constructor(fruits: FruitView) {
    const wall = createWall(),
      ground = createGround(),
      awning = createAwning(),
      rail = createRail();
    this.solids.push(wall, ground, awning, rail);
    this.root.add(wall, ground, awning, rail, this.shelves);
    this.fillShelves(fruits);
  }

  /** 옆 진열대는 화면이 넓을 때만 그린다(세로 화면에서는 보이지 않는다) */
  showShelves(isWide: boolean) {
    this.shelves.visible = isWide;
  }

  dispose() {
    for (const solid of this.solids) {
      solid.geometry.dispose();
      const { material } = solid;
      if (material === this.timber) continue;
      if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
      material.dispose();
    }
    for (const tag of this.tags) disposeTag(tag);
    for (const pile of this.piles) {
      pile.geometry.dispose();
      pile.dispose();
    }
    disposeTimber(this.timber);
  }

  /* ─── 내부 ─────────────────────────── */

  // 양옆에 두 단씩: 비스듬히 앞으로 기울인 상자에 과일이 수북하다
  private fillShelves(fruits: FruitView) {
    const planks: Plank[] = [];
    const bins = [
      { x: -2.75, y: 0.2, z: 0, tier: 3, price: "사과 3,000" },
      { x: 2.75, y: 0.2, z: 0, tier: 2, price: "귤 2,000" },
      { x: -2.75, y: 1.45, z: -0.85, tier: 5, price: "참외 5,000" },
      { x: 2.75, y: 1.45, z: -0.85, tier: 4, price: "복숭아 4,000" },
      { x: -4.75, y: 0.2, z: 0, tier: 4, price: "복숭아 4,000" },
      { x: 4.75, y: 0.2, z: 0, tier: 1, price: "체리 6,000" },
      { x: -4.75, y: 1.45, z: -0.85, tier: 1, price: "체리 6,000" },
      { x: 4.75, y: 1.45, z: -0.85, tier: 5, price: "참외 5,000" },
    ];
    for (const { x, y, z, tier, price } of bins) {
      const bin = binPlanks(x, y, z);
      planks.push(...bin);
      const r = [0.1, 0.1, 0.135, 0.15, 0.16, 0.185][tier];
      const spots = heap(x, y, z, r),
        pile = fruits.pile(tier, spots, r);
      this.piles.push(pile);
      this.shelves.add(pile);
      const tag = createPriceTag(price, 1.0, 0.3);
      const low = y - 0.18,
        front = z + 0.72;
      tag.position.set(x, low, front);
      this.tags.push(tag);
      this.shelves.add(tag);
    }
    const wood = joinPlanks(planks, this.timber);
    this.solids.push(wood);
    this.shelves.add(wood);
  }
}

/* ─── 내부 ─────────────────────────── */

const BIN_WIDTH = 1.75,
  BIN_DEPTH = 1.05,
  BIN_LEAN = 0.42;

function binPlanks(x: number, y: number, z: number): Plank[] {
  const rise = Math.sin(BIN_LEAN) * BIN_DEPTH * 0.5,
    reach = Math.cos(BIN_LEAN) * BIN_DEPTH * 0.5;
  const legs = y - GROUND_Y;
  const planks: Plank[] = [
    { size: [BIN_WIDTH, 0.07, BIN_DEPTH], at: [x, y, z], color: WOOD_INSIDE, tilt: BIN_LEAN },
    { size: [BIN_WIDTH + 0.1, 0.24, 0.07], at: [x, y - rise + 0.06, z + reach], color: WOOD },
    { size: [BIN_WIDTH + 0.1, 0.3, 0.07], at: [x, y + rise + 0.08, z - reach], color: WOOD },
  ];
  for (const side of [-1, 1]) {
    const edge = x + (side * BIN_WIDTH) / 2;
    planks.push({
      size: [0.07, 0.26, BIN_DEPTH],
      at: [edge, y + 0.08, z],
      color: WOOD,
      tilt: BIN_LEAN,
    });
    planks.push({
      size: [0.12, legs, 0.12],
      at: [edge, GROUND_Y + legs / 2, z - reach + 0.1],
      color: WOOD_GRAIN,
    });
  }
  return planks;
}

// 기울인 바닥 위에 두 겹으로 쌓은 자리
function heap(x: number, y: number, z: number, r: number): THREE.Vector3[] {
  const spots: THREE.Vector3[] = [];
  const gap = r * 2.02;
  for (const layer of [0, 1]) {
    const wideFit = (BIN_WIDTH - 0.1) / gap,
      deepFit = (BIN_DEPTH - 0.08) / gap;
    const across = Math.floor(wideFit) - layer,
      deep = Math.floor(deepFit) - layer;
    for (let i = 0; i < across; i += 1)
      for (let j = 0; j < deep; j += 1) {
        const side = (i - (across - 1) / 2) * gap,
          along = (j - (deep - 1) / 2) * gap,
          up = r + 0.04 + layer * r * 1.45;
        const px = x + side,
          py = y - Math.sin(BIN_LEAN) * along + Math.cos(BIN_LEAN) * up,
          pz = z + Math.cos(BIN_LEAN) * along + Math.sin(BIN_LEAN) * up;
        const spot = new THREE.Vector3(px, py, pz);
        spots.push(spot);
      }
  }
  return spots;
}

// 벽은 빛을 받지 않는 그림 한 장이다: 아래로 갈수록 환한 노을과 낮게 걸린 해, 차양이 드리운 그늘
function createWall(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const pad = document.createElement("canvas");
  pad.width = 1024;
  pad.height = 512;
  const pen = pad.getContext("2d");
  if (pen) {
    const dusk = pen.createLinearGradient(0, 0, 0, 512);
    dusk.addColorStop(0, DUSK_TOP);
    dusk.addColorStop(0.5, DUSK_MIDDLE);
    dusk.addColorStop(1, DUSK_LOW);
    pen.fillStyle = dusk;
    pen.fillRect(0, 0, 1024, 512);
    // 번진 해무리 위에 또렷한 해
    const halo = pen.createRadialGradient(512, 196, 30, 512, 196, 210);
    halo.addColorStop(0, "rgba(255,214,140,.8)");
    halo.addColorStop(1, "rgba(255,214,140,0)");
    pen.fillStyle = halo;
    pen.fillRect(0, 0, 1024, 512);
    pen.fillStyle = SUN;
    pen.beginPath();
    const round = Math.PI * 2;
    pen.arc(512, 196, 62, 0, round);
    pen.fill();
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map });
  const sheet = new THREE.PlaneGeometry(19, 9.5),
    wall = new THREE.Mesh(sheet, material);
  wall.position.set(0, 2.9, WALL_Z);
  return wall;
}

function createGround(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const material = new THREE.MeshStandardMaterial({ color: PAVEMENT, roughness: 0.95 });
  material.envMapIntensity = 0.2;
  const sheet = new THREE.PlaneGeometry(24, 9),
    ground = new THREE.Mesh(sheet, material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, GROUND_Y, 1.6);
  ground.receiveShadow = true;
  return ground;
}

// 차양: 앞으로 내려온 줄무늬 지붕과 끝의 물결. 줄마다 색을 점에 넣어 한 덩어리로 그린다
function createAwning(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const stripe = 0.46,
    count = 25,
    front = 1.25,
    rise = 1.5;
  const spots: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const red = new THREE.Color(AWNING_RED),
    cream = new THREE.Color(AWNING_CREAM);
  const eave = VALANCE_Y + 0.26,
    ridge = eave + rise,
    fold = eave + 0.02,
    edge = front + 0.02,
    lap = front + 0.03;
  const push = (x: number, y: number, z: number, color: THREE.Color, dim: number) => {
    spots.push(x, y, z);
    const shade = color.clone().multiplyScalar(dim);
    colors.push(shade.r, shade.g, shade.b);
    return spots.length / 3 - 1;
  };
  for (let i = 0; i < count; i += 1) {
    const from = (i - count / 2) * stripe,
      to = from + stripe,
      color = i % 2 === 0 ? red : cream;
    const a = push(from, eave, front, color, 1),
      b = push(to, eave, front, color, 1),
      c = push(to, ridge, WALL_Z, color, 0.92),
      d = push(from, ridge, WALL_Z, color, 0.92);
    index.push(a, b, c, a, c, d);
    // 드리운 끝: 네모 아래 반달
    const left = push(from, fold, edge, color, 1),
      right = push(to, fold, edge, color, 1);
    let last = left;
    const arc = 10;
    for (let k = 0; k <= arc; k += 1) {
      const turn = Math.PI + (k / arc) * Math.PI,
        x = (from + to) / 2 + Math.cos(turn) * (stripe / 2),
        y = VALANCE_Y + Math.sin(turn) * 0.17;
      const at = push(x, y, lap, color, 0.96);
      index.push(right, last, at);
      last = at;
    }
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(spots, 3),
    color = new THREE.Float32BufferAttribute(colors, 3);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  material.envMapIntensity = 0.4;
  return new THREE.Mesh(geometry, material);
}

function createRail(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const geometry = new THREE.CylinderGeometry(0.035, 0.035, 14, 8);
  const quarter = Math.PI / 2;
  geometry.rotateZ(quarter);
  const material = new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.4 });
  const rail = new THREE.Mesh(geometry, material);
  rail.position.set(0, RAIL_Y, -0.45);
  return rail;
}

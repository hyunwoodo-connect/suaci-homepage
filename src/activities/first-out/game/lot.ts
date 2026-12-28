import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Cell } from "./board";
import { SIZE } from "./board";
import { HALF, PILLAR_TOP, spotOf } from "./grid";
import {
  ARM,
  ARM_BAND,
  BLOCK_ROOF,
  BLOCKS,
  BOOTH,
  BOOTH_ROOF,
  CONE,
  CONE_BAND,
  FLOOR,
  FLOOR_EDGE,
  GROUND,
  LAMP,
  LEAF,
  LEAF_LIGHT,
  LINE,
  PANE,
  PILLAR,
  PILLAR_BAND,
  PLANTER,
  POLE,
  ROAD,
  ROAD_DASH,
  SIDEWALK,
  SIDEWALK_EDGE,
  SIGN,
  SIGN_TEXT,
  SOIL,
  TRUNK,
  WALL,
  WALL_BAND,
} from "./palette";
import { fit } from "./props";
import type { Lump } from "./solid";
import { drawTexture, scrap, Solid, toyMaterial } from "./solid";

// 주차장과 그 둘레의 동네: 바닥과 주차선, 낮은 벽, 출구의 차단기와 초소, 요일 표지, 앞마당의 보도·화단·고깔,
// 길 건너의 찻길·나무·건물. 기둥만 판마다 다시 세운다

/** 주차장 둘레(차가 서지 않는 바닥)의 너비 · 벽의 높이와 두께(m) */
const APRON = 0.34,
  WALL_HEIGHT = 0.42,
  WALL_THICK = 0.2;
/** 뒷벽의 높이 · 둘레 바닥의 반 너비와 길이, 그 가운데(m) */
const BACK_HEIGHT = 1.75,
  GROUND_HALF = 6.5,
  GROUND_LONG = 60,
  GROUND_AT = -6,
  GROUND_WIDE = 60,
  BACK_Z = -HALF - 0.44;
/** 출구의 반 너비(내 차는 2열이나 3열에 선다 — 두 열을 다 터 둔다) */
const EXIT_HALF = 1.15;
/** 차단기: 막대의 축(초소 옆) · 막대의 길이 · 다 열린 각 */
const BEHIND = -HALF - 0.58,
  ARM_PIVOT = new THREE.Vector3(1.28, 0.62, BEHIND),
  ARM_LENGTH = 2.35,
  ARM_OPEN = 1.35;
/** 초소의 자리 */
const BOOTH_AT = new THREE.Vector3(1.95, 0, BEHIND);

/** 앞마당(아바타가 기다리는 보도): 가운데와 깊이(m) */
const YARD_AT = HALF + 2.75,
  YARD_DEEP = 4.6;
/** 화단의 자리(양옆) · 고깔들의 자리 */
const PLANTER_X = 2.7,
  PLANTER_Z = HALF + 1.35,
  CONES: readonly (readonly [number, number])[] = [
    [-1.75, HALF + 1.2],
    [1.6, HALF + 2.9],
    [-2.9, HALF + 3.3],
  ];
/** 길 건너: 찻길의 가운데 · 건물들이 선 줄(m) */
const ROAD_Z = -HALF - 4.9,
  BLOCK_Z = -HALF - 9;
/** 건물들: 가운데 x · 너비 · 높이 */
const BLOCK_SPANS: readonly (readonly [number, number, number])[] = [
  [-7.6, 4.2, 2.5],
  [-3, 4.4, 3.8],
  [1.9, 4.6, 2.9],
  [6.9, 4.4, 4.1],
];
/** 나무들의 자리와 크기 */
const TREES: readonly (readonly [number, number, number])[] = [
  [-5.3, -HALF - 1.7, 1.15],
  [5.2, -HALF - 2.4, 1.3],
  [3.2, -HALF - 3.4, 0.9],
  [-6.4, HALF + 0.4, 1],
  [6.3, HALF - 0.6, 1.1],
];
/** 받은 소품: 정류장의 자리·키·도는 각, 꽃의 키 */
const STOP_Z = -HALF - 2.3,
  STOP_AT = new THREE.Vector3(-2.4, 0, STOP_Z),
  STOP_TALL = 2.2,
  STOP_TURN = Math.PI / 2,
  FLOWER_TALL = 1.15;

/** 받은 소품 모델(못 받았으면 비워 둔다) */
export interface LotProps {
  stop: THREE.Object3D | null;
  flower: THREE.Object3D | null;
}

/** 주차장 */
export class Lot {
  readonly root = new THREE.Group();
  /** 뒷벽 위(양의 자리) */
  readonly perch = new THREE.Vector3(2.75, BACK_HEIGHT, BACK_Z);
  private readonly shell: Lump;
  private readonly town: Lump;
  private readonly floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly arm = new THREE.Group();
  private readonly armMesh: Lump;
  private readonly sign: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private pillars: Lump | null = null;
  private open = 0;
  private wantOpen = 0;

  constructor() {
    this.floor = buildFloor();
    this.shell = buildShell();
    this.armMesh = buildArm();
    this.arm.position.copy(ARM_PIVOT);
    this.arm.add(this.armMesh);
    this.sign = buildSign();
    this.town = buildTown();
    this.root.add(this.floor, this.shell, this.town, this.arm, this.sign);
    this.setDay("월");
  }

  /** 받은 소품을 놓는다: 길 건너의 정류장, 화단의 꽃 */
  addProps(props: LotProps) {
    if (props.stop) {
      const stop = fit(props.stop, { tall: STOP_TALL }, STOP_TURN);
      stop.position.copy(STOP_AT);
      this.root.add(stop);
    }
    if (!props.flower) return;
    for (const side of [-1, 1])
      for (const [k, lean] of [-0.3, 0.32].entries()) {
        const tall = FLOWER_TALL - k * 0.2,
          turn = side * 0.5 + lean,
          flower = fit(props.flower, { tall }, turn),
          x = side * PLANTER_X + lean;
        flower.position.set(x, 0.42, PLANTER_Z);
        this.root.add(flower);
      }
  }

  /** 기둥을 다시 세운다 */
  setPillars(cells: readonly Cell[]) {
    if (this.pillars) scrap(this.pillars);
    this.pillars = null;
    if (cells.length === 0) return;
    const solid = new Solid();
    for (const cell of cells) {
      const centre = { x: cell.x + 0.5, y: cell.y + 0.5 },
        { x, z } = spotOf(centre),
        middle = PILLAR_TOP / 2;
      solid.box([0.78, PILLAR_TOP, 0.78], PILLAR, { at: [x, middle, z] }, 0.12);
      solid.box([0.82, 0.16, 0.82], PILLAR_BAND, { at: [x, 0.36, z] }, 0.06);
    }
    const material = toyMaterial();
    this.pillars = solid.mesh(material);
    this.root.add(this.pillars);
  }

  /** 출구 위 표지에 요일을 적는다 */
  setDay(mark: string) {
    const { material } = this.sign;
    material.map?.dispose();
    material.map = drawTexture(256, 128, (pen) => drawSign(pen, mark));
    material.needsUpdate = true;
  }

  /** 차단기를 연다·닫는다 */
  setOpen(isOpen: boolean) {
    this.wantOpen = Number(isOpen);
  }

  /** 한 프레임 */
  update(dt: number) {
    this.open += (this.wantOpen - this.open) * ease(7, dt);
    this.arm.rotation.z = -this.open * ARM_OPEN;
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.floor, this.shell, this.town, this.armMesh, this.sign]) scrap(mesh);
    if (this.pillars) scrap(this.pillars);
    this.root.removeFromParent();
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥: 주차선을 그린 그림 한 장(그림자를 받는다)
function buildFloor(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const side = SIZE + APRON * 2,
    px = 1024 / side;
  const map = drawTexture(1024, 1024, (pen) => {
    pen.fillStyle = FLOOR_EDGE;
    pen.fillRect(0, 0, 1024, 1024);
    const inset = APRON * px,
      inner = SIZE * px;
    pen.fillStyle = FLOOR;
    pen.beginPath();
    const from = inset - 10,
      across = inner + 20;
    pen.roundRect(from, from, across, across, 26);
    pen.fill();
    pen.strokeStyle = LINE;
    pen.lineWidth = 7;
    pen.lineCap = "round";
    pen.globalAlpha = 0.95;
    // 칸마다 모서리에 짧은 주차선
    for (let k = 0; k <= SIZE; k += 1)
      for (let row = 0; row < SIZE; row += 1) {
        const x = inset + k * px,
          top = inset + row * px + px * 0.2,
          bottom = inset + row * px + px * 0.8;
        pen.beginPath();
        pen.moveTo(x, top);
        pen.lineTo(x, bottom);
        pen.stroke();
      }
    pen.globalAlpha = 1;
  });
  const geometry = new THREE.PlaneGeometry(side, side),
    material = new THREE.MeshStandardMaterial({ map, roughness: 0.85 }),
    floor = new THREE.Mesh(geometry, material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

// 벽 한 바퀴(출구만 터 둔다)와 초소, 출구 너머의 오르막
function buildShell(): Lump {
  const solid = new Solid(),
    edge = HALF + APRON,
    long = edge * 2 + WALL_THICK,
    middle = WALL_HEIGHT / 2,
    band = WALL_HEIGHT - 0.09;
  const wall = (width: number, depth: number, x: number, z: number) => {
    solid.box([width, WALL_HEIGHT, depth], WALL, { at: [x, middle, z] }, 0.08);
    const bandWidth = width + 0.02,
      bandDepth = depth + 0.02;
    solid.box([bandWidth, 0.1, bandDepth], WALL_BAND, { at: [x, band, z] }, 0.04);
  };
  wall(WALL_THICK, long, -edge, 0);
  wall(WALL_THICK, long, edge, 0);
  // 앞 벽은 낮게 — 아바타와 내 차를 가리지 않는다
  solid.box([long, 0.2, WALL_THICK], WALL, { at: [0, 0.1, edge] }, 0.08);
  // 뒷벽은 높다(출구만 터 둔다) — 화면 위쪽을 채우고 요일 표지가 걸린다
  const backWidth = GROUND_HALF - EXIT_HALF,
    backAt = EXIT_HALF + backWidth / 2,
    backMiddle = BACK_HEIGHT / 2,
    backBand = BACK_HEIGHT - 0.14,
    backZ = BACK_Z,
    bandWide = backWidth + 0.02;
  for (const x of [-backAt, backAt]) {
    solid.box([backWidth, BACK_HEIGHT, 0.3], WALL, { at: [x, backMiddle, backZ] }, 0.1);
    solid.box([bandWide, 0.16, 0.32], WALL_BAND, { at: [x, backBand, backZ] }, 0.05);
    solid.box([bandWide, 0.1, 0.32], BOOTH_ROOF, { at: [x, 0.3, backZ] }, 0.04);
  }
  // 주차장 둘레의 넓은 바닥
  solid.box([GROUND_WIDE, 0.2, GROUND_LONG], GROUND, { at: [0, -0.11, GROUND_AT] }, 0.08);
  // 출구 너머의 오르막길
  const rampWidth = EXIT_HALF * 2,
    rampAt = -edge - 1.9;
  solid.box([rampWidth, 0.12, 4], FLOOR, { at: [0, -0.04, rampAt] }, 0.05);
  // 초소: 몸과 지붕, 창
  const { x, z } = BOOTH_AT;
  solid.box([0.8, 0.95, 0.8], BOOTH, { at: [x, 0.48, z] }, 0.1);
  solid.box([0.98, 0.16, 0.98], BOOTH_ROOF, { at: [x, 1.03, z] }, 0.07);
  const pane = z + 0.4;
  solid.box([0.5, 0.3, 0.05], BOOTH_ROOF, { at: [x, 0.62, pane] }, 0.02);
  // 차단기의 기둥
  solid.box([0.2, 0.75, 0.2], BOOTH_ROOF, { at: [ARM_PIVOT.x, 0.37, ARM_PIVOT.z] }, 0.06);
  const matte = toyMaterial(0.55);
  return solid.mesh(matte);
}

// 둘레의 동네(한 덩이): 앞마당의 보도·화단·고깔, 뒷벽의 가로등, 길 건너의 찻길·나무·건물
function buildTown(): Lump {
  const solid = new Solid();
  // 앞마당: 아바타가 기다리는 보도와 그 턱
  solid.box([GROUND_WIDE, 0.12, YARD_DEEP], SIDEWALK, { at: [0, -0.055, YARD_AT] }, 0.05);
  const curbZ = YARD_AT - YARD_DEEP / 2 + 0.06;
  solid.box([GROUND_WIDE, 0.14, 0.16], SIDEWALK_EDGE, { at: [0, -0.05, curbZ] }, 0.04);
  for (const side of [-1, 1]) {
    const x = side * PLANTER_X;
    solid.box([1.5, 0.44, 0.8], PLANTER, { at: [x, 0.22, PLANTER_Z] }, 0.12);
    solid.box([1.3, 0.1, 0.6], SOIL, { at: [x, 0.42, PLANTER_Z] }, 0.04);
  }
  for (const [x, z] of CONES) {
    solid.box([0.42, 0.06, 0.42], CONE, { at: [x, 0.03, z] }, 0.02);
    solid.tube(0.05, 0.17, 0.5, CONE, { at: [x, 0.3, z] });
    solid.tube(0.092, 0.118, 0.11, CONE_BAND, { at: [x, 0.33, z] });
  }
  // 뒷벽 두 귀퉁이의 가로등
  for (const side of [-1, 1]) {
    const x = side * (HALF + 0.5),
      inward = x - side * 0.42;
    solid.tube(0.07, 0.09, 3.3, POLE, { at: [x, 1.65, BACK_Z] });
    solid.box([0.95, 0.1, 0.1], POLE, { at: [inward, 3.3, BACK_Z] }, 0.04);
    const lampX = x - side * 0.86;
    solid.ball(0.24, LAMP, { at: [lampX, 3.2, BACK_Z], size: [1, 0.8, 1] });
  }
  // 길 건너의 찻길과 점선
  solid.box([GROUND_WIDE, 0.1, 3.2], ROAD, { at: [0, -0.045, ROAD_Z] }, 0.04);
  for (let x = -13; x <= 13; x += 2.6)
    solid.box([1.2, 0.02, 0.16], ROAD_DASH, { at: [x, 0.012, ROAD_Z] }, 0.008);
  for (const [x, z, size] of TREES) {
    const trunk = 0.5 * size,
      crown = 1.25 * size,
      top = 1.95 * size;
    solid.tube(0.11, 0.15, 1, TRUNK, { at: [x, trunk, z], size: [size, size, size] });
    const squat = size * 0.92,
      tipX = x + 0.12,
      tipZ = z + 0.1;
    solid.ball(0.72, LEAF, { at: [x, crown, z], size: [size, squat, size] });
    solid.ball(0.46, LEAF_LIGHT, { at: [tipX, top, tipZ], size: [size, size, size] });
  }
  for (const [index, span] of BLOCK_SPANS.entries()) addBlock(solid, index, span);
  const matte = toyMaterial(0.6);
  return solid.mesh(matte);
}

// 건물 하나: 둥근 상자에 창이 줄지어 박혀 있고, 지붕에 흰 테를 둘렀다
function addBlock(solid: Solid, index: number, span: readonly [number, number, number]) {
  const [x, width, height] = span,
    middle = height / 2,
    front = BLOCK_Z + 2.02,
    lip = width + 0.2;
  const wall = BLOCKS[index % BLOCKS.length];
  solid.box([width, height, 4], wall, { at: [x, middle, BLOCK_Z] }, 0.25);
  solid.box([lip, 0.3, 4.2], BLOCK_ROOF, { at: [x, height, BLOCK_Z] }, 0.12);
  const across = width / 1.25,
    up = (height - 0.8) / 1.35,
    columns = Math.floor(across),
    rows = Math.floor(up),
    left = x - ((columns - 1) * 1.25) / 2;
  for (let column = 0; column < columns; column += 1)
    for (let row = 0; row < rows; row += 1) {
      const paneX = left + column * 1.25,
        paneY = 1.15 + row * 1.35,
        pane = new THREE.BoxGeometry(0.72, 0.8, 0.08);
      solid.add(pane, PANE, { at: [paneX, paneY, front] });
    }
}

// 차단기의 막대: 축에서 -x 쪽으로 뻗고, 빨간 띠를 두른다
function buildArm(): Lump {
  const solid = new Solid(),
    half = -ARM_LENGTH / 2;
  solid.box([ARM_LENGTH, 0.13, 0.11], ARM, { at: [half, 0, 0] }, 0.05);
  for (let k = 0; k < 4; k += 1) {
    const x = -0.35 - k * 0.56;
    solid.box([0.22, 0.14, 0.12], ARM_BAND, { at: [x, 0, 0] }, 0.04);
  }
  solid.ball(0.13, ARM_BAND, { at: [0, 0, 0] });
  const material = toyMaterial();
  return solid.mesh(material);
}

// 출구 위에 뜬 요일 표지(그림은 setDay 가 그린다)
function buildSign(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const geometry = new THREE.PlaneGeometry(1.9, 0.95),
    material = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true }),
    sign = new THREE.Mesh(geometry, material);
  const front = BACK_Z + 0.18;
  sign.position.set(-2.25, 1.02, front);
  return sign;
}

function drawSign(pen: CanvasRenderingContext2D, mark: string) {
  pen.fillStyle = SIGN;
  pen.beginPath();
  pen.roundRect(4, 4, 248, 120, 30);
  pen.fill();
  pen.fillStyle = SIGN_TEXT;
  pen.font = "800 64px system-ui, sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(`${mark}요일 퇴근`, 128, 68, 220);
}

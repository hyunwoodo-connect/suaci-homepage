import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Cell } from "./board";
import { SIZE } from "./board";
import { HALF, PILLAR_TOP, spotOf } from "./grid";
import {
  ARM,
  ARM_BAND,
  BOOTH,
  BOOTH_ROOF,
  FLOOR,
  FLOOR_EDGE,
  GROUND,
  LINE,
  PILLAR,
  PILLAR_BAND,
  SIGN,
  SIGN_TEXT,
  WALL,
  WALL_BAND,
} from "./palette";
import type { Lump } from "./solid";
import { drawTexture, scrap, Solid, toyMaterial } from "./solid";

// 주차장: 바닥과 주차선, 낮은 벽, 출구의 차단기와 초소, 요일 표지. 기둥만 판마다 다시 세운다

/** 주차장 둘레(차가 서지 않는 바닥)의 너비 · 벽의 높이와 두께(m) */
const APRON = 0.34,
  WALL_HEIGHT = 0.42,
  WALL_THICK = 0.2;
/** 뒷벽의 높이 · 둘레 바닥의 반 너비와 길이, 그 가운데(m) */
const BACK_HEIGHT = 1.75,
  GROUND_HALF = 6.5,
  GROUND_LONG = 44,
  GROUND_AT = -1.5,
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

/** 주차장 */
export class Lot {
  readonly root = new THREE.Group();
  /** 뒷벽 위(고양이의 집) */
  readonly perch = new THREE.Vector3(2.75, BACK_HEIGHT, BACK_Z);
  private readonly shell: Lump;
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
    this.root.add(this.floor, this.shell, this.arm, this.sign);
    this.setDay("월");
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
    for (const mesh of [this.floor, this.shell, this.armMesh, this.sign]) scrap(mesh);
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

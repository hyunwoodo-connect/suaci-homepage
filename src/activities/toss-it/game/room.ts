import * as THREE from "three";

import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";

import { WALL_Z } from "./flight";
import {
  CABINET,
  CHAIR_DARK,
  CITY_LIGHT,
  COOLER,
  DESK,
  FLOOR,
  FLOOR_SEAM,
  LEAF,
  NIGHT,
  PAPER,
  POT,
  SCREEN,
  SCREEN_GLOW,
  STAMP,
  TRIM,
  WALL,
  WALL_DARK,
  WATER,
} from "./palette";

// 다들 퇴근한 밤의 사무실: 산호색 카펫, 남색 벽에 길게 난 창(밖은 밤의 도시), 내 책상과 불 꺼진 남의 책상들.
// 가구는 한 덩이로 구워 한 번에 그린다. 가운데(종이가 나는 길)는 비워 둔다

/** 방의 너비와 앞뒤 길이(m) — 가로로 넓은 화면에서도 끝이 보이지 않게 */
const ROOM_WIDTH = 26,
  ROOM_DEPTH = 18;
/** 벽의 높이·창의 아래와 위(m) */
const WALL_HEIGHT = 4.6,
  SILL = 1.35,
  LINTEL = 3.15;
/** 카펫 타일 한 장(m) */
const TILE = 1.2;
/** 내 책상의 자리(가운데)와 높이(m) — 종이 더미가 여기 있다 */
export const DESK_AT = { x: -1.12, z: -0.62 } as const;
/** 책상 위 종이 더미의 꼭대기(m) */
export const STACK_TOP = new THREE.Vector3(-0.74, 0.9, -0.5);

/** 사무실 */
export class Room {
  readonly root = new THREE.Group();
  private readonly carpet: THREE.CanvasTexture;
  private readonly view: THREE.CanvasTexture;
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.carpet = drawTexture(128, 128, paintCarpet);
    this.carpet.wrapS = THREE.RepeatWrapping;
    this.carpet.wrapT = THREE.RepeatWrapping;
    const across = ROOM_WIDTH / TILE,
      deep = ROOM_DEPTH / TILE;
    this.carpet.repeat.set(across, deep);
    this.view = drawTexture(512, 256, paintNight);
    this.view.wrapS = THREE.RepeatWrapping;
    const blocks = ROOM_WIDTH / 5.2;
    this.view.repeat.set(blocks, 1);
    this.addFloor();
    this.addWall();
    this.addFurniture();
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.carpet.dispose();
    this.view.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private addFloor() {
    const geometry = new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH),
      material = new THREE.MeshStandardMaterial({ map: this.carpet, roughness: 0.96 });
    material.envMapIntensity = 0.25;
    const floor = new THREE.Mesh(geometry, material);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = WALL_Z + ROOM_DEPTH / 2;
    floor.receiveShadow = true;
    this.keep(floor);
  }

  private addWall() {
    const geometry = new THREE.PlaneGeometry(ROOM_WIDTH, WALL_HEIGHT),
      material = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.9 });
    material.envMapIntensity = 0.2;
    const wall = new THREE.Mesh(geometry, material);
    const middle = WALL_HEIGHT / 2;
    wall.position.set(0, middle, WALL_Z);
    wall.receiveShadow = true;
    this.keep(wall);
    // 창밖은 스스로 빛난다 — 방의 빛에 따라 어두워지지 않는다
    const tall = LINTEL - SILL,
      pane = new THREE.PlaneGeometry(ROOM_WIDTH, tall),
      night = new THREE.MeshBasicMaterial({ map: this.view }),
      glass = new THREE.Mesh(pane, night);
    const eye = SILL + tall / 2,
      front = WALL_Z + 0.02;
    glass.position.set(0, eye, front);
    this.keep(glass);
  }

  private addFurniture() {
    const solid = new Solid();
    const back = WALL_Z + 0.06;
    solid.box([ROOM_WIDTH, 0.16, 0.06], TRIM, { at: [0, 0.08, back] }, 0.02);
    solid.box([ROOM_WIDTH, 0.07, 0.12], TRIM, { at: [0, SILL, back] }, 0.02);
    solid.box([ROOM_WIDTH, 0.07, 0.1], TRIM, { at: [0, LINTEL, back] }, 0.02);
    const middle = (SILL + LINTEL) / 2,
      tall = LINTEL - SILL;
    for (let x = -ROOM_WIDTH / 2 + 0.85; x < ROOM_WIDTH / 2; x += 1.7)
      solid.box([0.06, tall, 0.07], TRIM, { at: [x, middle, back] }, 0.02);
    addDesk(solid, DESK_AT.x, DESK_AT.z, 0.42, true);
    addPaperStack(solid);
    // 불 꺼진 남의 자리들: 가운데 길 밖에만 둔다
    for (const z of [-0.4, -3.1, -5.6]) {
      addDesk(solid, -3.5, z, 0.2, false);
      addDesk(solid, 3.6, z, -0.2, false);
      addDesk(solid, -6.4, z, 0, false);
      addDesk(solid, 6.6, z, 0, false);
    }
    const shelf = WALL_Z + 0.34,
      handle = shelf + 0.26,
      corner = shelf + 0.75;
    for (const x of [-9.6, -7.9, -6.2, -4.5, -2.9, 2.95, 4.6, 6.3, 8, 9.7])
      solid.box([1.55, 0.92, 0.5], CABINET, { at: [x, 0.46, shelf] }, 0.05);
    for (const x of [-9.6, -7.9, -6.2, -4.5, -2.9, 2.95, 4.6, 6.3, 8, 9.7])
      solid.box([1.3, 0.05, 0.03], WALL_DARK, { at: [x, 0.62, handle] }, 0.01);
    addPlant(solid, -2.9, 0.92, shelf, 0.8);
    addPlant(solid, 4.6, 0.92, shelf, 0.7);
    addPlant(solid, 2.35, 0, -0.9, 1.25);
    addCooler(solid, 2.95, corner);
    const material = toyMaterial();
    const furniture = solid.mesh(material);
    this.keep(furniture);
  }

  private keep(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
    this.geometries.push(mesh.geometry);
    this.materials.push(mesh.material);
    this.root.add(mesh);
  }
}

/* ─── 내부 ─────────────────────────── */

interface DeskPart {
  size: [number, number, number];
  color: string;
  /** 책상 가운데에서 떨어진 자리 */
  off: [number, number, number];
  round: number;
}

// 책상 하나: 상판·다리·모니터. isMine 이면 모니터가 켜져 있고 사람 쪽을 본다
function addDesk(solid: Solid, x: number, z: number, turn: number, isMine: boolean) {
  const spin = new THREE.Matrix4().makeRotationY(turn);
  const at = (dx: number, y: number, dz: number): [number, number, number] => {
    const moved = new THREE.Vector3(dx, y, dz).applyMatrix4(spin);
    return [x + moved.x, y, z + moved.z];
  };
  const face: [number, number, number] = [0, turn, 0];
  const glow = isMine ? SCREEN_GLOW : SCREEN;
  const parts: DeskPart[] = [
    { size: [1.25, 0.06, 0.66], color: DESK, off: [0, 0.74, 0], round: 0.025 },
    { size: [0.06, 0.72, 0.56], color: TRIM, off: [-0.55, 0.36, 0], round: 0.02 },
    { size: [0.06, 0.72, 0.56], color: TRIM, off: [0.55, 0.36, 0], round: 0.02 },
    { size: [0.56, 0.36, 0.04], color: SCREEN, off: [-0.2, 1.08, -0.2], round: 0.02 },
    { size: [0.5, 0.3, 0.02], color: glow, off: [-0.2, 1.08, -0.176], round: 0.008 },
    { size: [0.06, 0.16, 0.05], color: SCREEN, off: [-0.2, 0.84, -0.22], round: 0.015 },
    { size: [0.24, 0.02, 0.16], color: SCREEN, off: [-0.2, 0.775, -0.2], round: 0.008 },
    { size: [0.4, 0.02, 0.13], color: TRIM, off: [-0.2, 0.775, 0.1], round: 0.008 },
  ];
  // 남의 자리에는 빈 의자가 있다
  if (!isMine)
    parts.push(
      { size: [0.5, 0.07, 0.5], color: CHAIR_DARK, off: [0.05, 0.48, 0.62], round: 0.03 },
      { size: [0.46, 0.36, 0.07], color: CHAIR_DARK, off: [0.05, 0.8, 0.84], round: 0.03 },
      { size: [0.06, 0.44, 0.06], color: TRIM, off: [0.05, 0.24, 0.62], round: 0.02 },
      { size: [0.44, 0.04, 0.44], color: CHAIR_DARK, off: [0.05, 0.03, 0.62], round: 0.02 },
    );
  for (const { size, color, off, round } of parts) {
    const place = at(...off);
    solid.box(size, color, { at: place, turn: face }, round);
  }
}

// 반려된 보고서 더미: 맨 위 장에 빨간 도장
function addPaperStack(solid: Solid) {
  const { x, y, z } = STACK_TOP;
  const turn: [number, number, number] = [0, 0.3, 0];
  const pile = y - 0.075,
    sheet = y - 0.004,
    askew = x + 0.01;
  solid.box([0.24, 0.13, 0.32], PAPER, { at: [x, pile, z], turn }, 0.012);
  solid.box([0.25, 0.012, 0.33], PAPER, { at: [askew, sheet, z], turn: [0, 0.42, 0] }, 0.004);
  const stampX = x + 0.04,
    stampY = y + 0.004,
    stampZ = z + 0.06;
  solid.tube(0.05, 0.05, 0.006, STAMP, { at: [stampX, stampY, stampZ] });
}

function addPlant(solid: Solid, x: number, y: number, z: number, size: number) {
  const pot = 0.3 * size;
  const rim = 0.16 * size,
    foot = 0.12 * size,
    middle = y + pot / 2;
  solid.tube(rim, foot, pot, POT, { at: [x, middle, z] });
  for (let i = 0; i < 7; i += 1) {
    const turn = (i / 7) * Math.PI * 2,
      lean = 0.5 + (i % 3) * 0.16,
      reach = 0.2 * size,
      height = y + pot + 0.22 * size + (i % 2) * 0.1 * size;
    const blade = 0.2 * size,
      leaf = new THREE.SphereGeometry(blade, 10, 8);
    solid.add(leaf, LEAF, {
      at: [x + Math.cos(turn) * reach, height, z + Math.sin(turn) * reach],
      turn: [Math.sin(turn) * lean, 0, -Math.cos(turn) * lean],
      size: [0.5, 1.25, 0.16],
    });
  }
}

function addCooler(solid: Solid, x: number, z: number) {
  solid.box([0.36, 0.95, 0.36], COOLER, { at: [x, 0.475, z] }, 0.05);
  solid.tube(0.15, 0.17, 0.42, WATER, { at: [x, 1.17, z] });
  solid.ball(0.15, WATER, { at: [x, 1.38, z] });
}

function paintCarpet(pen: CanvasRenderingContext2D) {
  pen.fillStyle = FLOOR;
  pen.fillRect(0, 0, 128, 128);
  // 카펫의 올: 흐린 점
  for (let i = 0; i < 520; i += 1) {
    const x = (i * 53) % 128,
      y = (i * 97 + ((i * i) % 31)) % 128;
    pen.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(120,30,10,.06)";
    pen.fillRect(x, y, 2, 2);
  }
  pen.fillStyle = FLOOR_SEAM;
  pen.fillRect(0, 0, 128, 2);
  pen.fillRect(0, 0, 2, 128);
}

// 창밖: 밤하늘과 불 켜진 창이 드문드문한 건물들
function paintNight(pen: CanvasRenderingContext2D) {
  const sky = pen.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, NIGHT);
  sky.addColorStop(1, "#2a2f73");
  pen.fillStyle = sky;
  pen.fillRect(0, 0, 512, 256);
  let x = 0;
  for (let i = 0; x < 512; i += 1) {
    const width = 34 + ((i * 37) % 44),
      height = 70 + ((i * 59) % 130);
    pen.fillStyle = i % 2 ? "#0f1338" : "#131842";
    const roof = 256 - height;
    pen.fillRect(x, roof, width, height);
    pen.fillStyle = CITY_LIGHT;
    for (let row = 0; row * 16 < height - 14; row += 1)
      for (let col = 0; col * 11 < width - 12; col += 1)
        if ((i * 7 + row * 5 + col * 3) % 5 === 0) {
          const left = x + 6 + col * 11,
            top = roof + 8 + row * 16;
          pen.fillRect(left, top, 5, 7);
        }
    x += width + 3;
  }
  pen.fillStyle = "#fff3c4";
  pen.beginPath();
  const whole = Math.PI * 2;
  pen.arc(408, 46, 17, 0, whole);
  pen.fill();
}

import * as THREE from "three";

import type { Lump } from "@/lib/game-kit/solid";
import { drawTexture } from "@/lib/game-kit/solid";

import { cellX, cellZ, worldX, worldZ } from "./fit";
import * as C from "./palette";
import type { Props } from "./props";
import { fitProp } from "./props";
import type { Room } from "./room";
import { cellAt, COLS, ROWS, xOf, yOf } from "./room";
import { Solid, toyMaterial } from "./solid";

// 거실: 화면 아래 끝까지 이어지는 나무 바닥과 러그, 걸레받이를 두른 낮은 옆벽과 문턱, 판마다 바뀌는 낮은 가구·장난감과 충전대, 그리고 방 바깥의 소파 자리(단 위의 소파·창·스탠드).
// 소파와 장난감·찻주전자·마카롱은 받은 모델이고, 벽·바닥·책장·탁자는 도형으로 짠다. 가구는 낮다 — 비스듬히 내려다보는 화면에서 뒤 칸의 먼지를 가리지 않게

/** 소파 자리 안의 자리들(소파 자리 기준: 원점은 방의 가장자리 한가운데, −z 가 방 바깥) */
export const SEAT_HEIGHT = 1.5,
  SEAT_Z = -1.75,
  PERCH: readonly [number, number, number] = [3.4, 0.3, -0.5];
/** 찻상 위(소파 자리 기준) */
const TEA: readonly [number, number, number] = [-4.3, 1.1, -0.9];
/** 스탠드의 자리와, 스탠드·화분이 서는 소파 뒤쪽 — 좁은 화면에서도 잘리지 않게 소파 곁에 붙인다 */
const LAMP_X = 4.5,
  BEHIND = -3.7;
/** 받은 소파의 너비와, 그 앞을 +z 로 돌리는 각 */
const SOFA_WIDE = 7.4,
  SOFA_FRONT = -Math.PI / 2;
/** 소파 자리의 배율 — 청소기에 타던 사람이 그 크기 그대로 앉는다 */
const LOUNGE_SCALE = 0.62;
/** 마루가 깔린 넓이(한 변): 화면 밖까지 */
const FLOOR_REACH = 90;
/** 옆벽의 키·두께와 방 가장자리에서 띄운 틈, 걸레받이의 키 */
const WALL_TALL = 2.2,
  WALL_THICK = 30,
  PC_WALL_THICK = 0.5,
  WALL_GAP = 0.42,
  SKIRT_TALL = 0.3;
/** 가구의 키(칸) */
const LOW = 0.42;
/** 한 칸짜리 자리에 놓는 장난감들(받은 모델의 이름과 맞출 크기) */
const TOYS: readonly { name: string; wide?: number; tall?: number }[] = [
  { name: "flower", tall: 1.15 },
  { name: "dice", wide: 0.78 },
  { name: "mushroom", wide: 0.84 },
  { name: "top", wide: 0.8 },
  { name: "gift", wide: 0.82 },
];

/** 거실 */
export class Den {
  readonly root = new THREE.Group();
  /** 소파 자리 — 눕힌 화면에서는 방의 긴 쪽으로 옮겨 앉는다 */
  readonly lounge = new THREE.Group();
  private readonly floorMap: THREE.CanvasTexture;
  private readonly glossy = toyMaterial(0.4);
  private readonly matte = toyMaterial(0.8);
  private readonly fixed: Lump[] = [];
  private furniture: Lump | null = null;
  /** 방의 껍데기: 마루와 옆벽·문턱(소파 자리와 같이 돈다) */
  private readonly shell = new THREE.Group();
  private walls: Lump | null = null;
  private isTurned = false;
  /** PC 화면에서만 보이는 옆방 둘 */
  private readonly annex: Lump;
  private isPc = false;
  private readonly toys = new THREE.Group();

  constructor(private readonly props: Props) {
    this.floorMap = planks();
    const floorMaterial = new THREE.MeshStandardMaterial({ map: this.floorMap, roughness: 0.7 }),
      floorShape = new THREE.PlaneGeometry(FLOOR_REACH, FLOOR_REACH),
      floor = new THREE.Mesh(floorShape, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const rug = new Solid();
    rug.tube(2.7, 2.7, 0.03, C.RUG_RIM, { at: [0, 0.015, 0] });
    rug.tube(2.45, 2.45, 0.04, C.RUG, { at: [0, 0.02, 0] });
    const ground = rug.mesh(this.matte, false);
    ground.receiveShadow = true;
    const lounge = buildLounge(this.glossy);
    this.fixed.push(ground, lounge);
    this.lounge.add(lounge);
    this.lounge.scale.setScalar(LOUNGE_SCALE);
    furnishLounge(this.lounge, props);
    this.annex = buildAnnex(this.matte);
    this.fixed.push(this.annex);
    this.shell.add(floor);
    this.root.add(this.shell, ground, this.lounge, this.toys, this.annex);
    this.turn(false, false);
  }

  /**
   * 소파 자리를 화면 뒤쪽으로 옮긴다: 세운 폰은 방의 위, 눕힌 화면은 방의 오른쪽.
   * 방의 옆벽과 문턱도 같이 돈다 — 화면 앞쪽은 벽 없이 마루가 화면 아래 끝까지 이어진다.
   * PC 화면은 옆이 넓다 — 옆벽을 얇게 세우고 그 너머에 옆방을 보인다
   */
  turn(isTurned: boolean, isPc: boolean) {
    const halfWide = (isTurned ? ROWS : COLS) / 2,
      halfDeep = (isTurned ? COLS : ROWS) / 2,
      yaw = isTurned ? -Math.PI / 2 : 0,
      thick = isPc ? PC_WALL_THICK : WALL_THICK;
    if (isTurned) this.lounge.position.set(halfDeep, 0, 0);
    else this.lounge.position.set(0, 0, -halfDeep);
    this.lounge.rotation.y = yaw;
    this.lounge.updateMatrixWorld(true);
    if (this.walls && this.isTurned === isTurned && this.isPc === isPc) return;
    this.isTurned = isTurned;
    this.isPc = isPc;
    this.annex.visible = isPc;
    this.walls?.removeFromParent();
    this.walls?.geometry.dispose();
    this.walls = buildWalls(halfWide, halfDeep, thick, this.matte);
    this.shell.rotation.y = yaw;
    this.shell.add(this.walls);
  }

  /** 이번 판의 방대로 가구와 충전대를 놓는다 */
  furnish(room: Room) {
    this.clearFurniture();
    const solid = new Solid();
    for (const block of blocksOf(room)) {
      buildPiece(solid, block);
      this.placeToys(block);
    }
    buildDock(solid, room.dock);
    this.furniture = solid.mesh(this.glossy);
    this.root.add(this.furniture);
  }

  /** 치운다 */
  dispose() {
    this.clearFurniture();
    this.walls?.geometry.dispose();
    for (const part of this.shell.children) (part as THREE.Mesh).geometry.dispose();
    for (const lump of this.fixed) lump.geometry.dispose();
    this.floorMap.dispose();
    this.glossy.dispose();
    this.matte.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  // 한 칸짜리 자리에는 장난감 하나, 넓은 평상 위에는 선물과 찻잔
  private placeToys({ x, y, wide, tall }: Block) {
    const cx = worldX(x) + (wide - 1) / 2,
      cz = worldZ(y) + (tall - 1) / 2,
      area = wide * tall;
    if (area === 1) {
      const pick = TOYS[(x * 3 + y) % TOYS.length],
        toy = fitProp(this.props, pick.name, pick);
      toy.position.set(cx, 0, cz);
      // 꽃은 얇아서 옆으로 돌면 안 보인다 — 늘 화면을 본다
      if (pick.name !== "flower") toy.rotation.y = (x + y) * 0.7;
      this.toys.add(toy);
    }
    if (area < 6) return;
    const gift = fitProp(this.props, "gift", { wide: 0.7 }),
      cup = fitProp(this.props, "teacup", { wide: 0.7 }),
      reach = (wide - 1) / 2 - 0.1;
    const left = cx - reach,
      right = cx + reach,
      top = LOW + 0.05;
    gift.position.set(left, top, cz);
    cup.position.set(right, top, cz);
    this.toys.add(gift, cup);
  }

  private clearFurniture() {
    this.toys.clear();
    this.furniture?.removeFromParent();
    this.furniture?.geometry.dispose();
    this.furniture = null;
  }
}

/* ─── 내부 ─────────────────────────── */

/** 붙어 있는 가구 칸의 네모 하나(칸 단위) */
interface Block {
  x: number;
  y: number;
  wide: number;
  tall: number;
}

// 나무 바닥: 세로로 긴 널과 엇갈린 이음매
function planks(): THREE.CanvasTexture {
  const map = drawTexture(288, 480, (pen) => {
    pen.fillStyle = C.FLOOR;
    pen.fillRect(0, 0, 288, 480);
    pen.strokeStyle = C.FLOOR_SEAM;
    pen.lineWidth = 2;
    for (let lane = 0; lane <= 9; lane += 1) {
      const x = lane * 32;
      pen.beginPath();
      pen.moveTo(x, 0);
      pen.lineTo(x, 480);
      pen.stroke();
      for (let k = 0; k < 4; k += 1) {
        const y = ((lane * 53) % 120) + k * 120;
        pen.beginPath();
        pen.moveTo(x, y);
        const end = x + 32;
        pen.lineTo(end, y);
        pen.stroke();
      }
    }
  });
  // 그림 한 장이 방 하나(9×15칸)를 덮는다 — 그 크기 그대로 되풀이해 깐다
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  const across = FLOOR_REACH / COLS,
    along = FLOOR_REACH / ROWS;
  map.repeat.set(across, along);
  return map;
}

// 옆방 둘(PC): 왼쪽은 침실(카펫·침대·화분), 오른쪽은 부엌(타일·식탁·찬장). 벽 너머라 청소기의 방과 섞여 보이지 않는다
function buildAnnex(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid();
  // 침실
  solid.box([30, 0.04, 60], C.TABLE_TOP, { at: [-20.4, 0.01, 6] }, 0.01);
  solid.box([4.4, 0.8, 6.2], C.TRIM, { at: [-9, 0.42, -2.6] }, 0.16);
  solid.box([4.5, 0.5, 4.3], C.POUF, { at: [-9, 0.78, -1.6] }, 0.2);
  solid.box([4.5, 0.54, 0.7], C.TRIM, { at: [-9, 0.8, -3.5] }, 0.2);
  solid.box([4.6, 1.7, 0.4], C.CRATE, { at: [-9, 0.85, -5.8] }, 0.16);
  for (const x of [-10, -8]) solid.box([1.6, 0.4, 0.9], C.SOFA, { at: [x, 1, -4.8] }, 0.18);
  solid.tube(1.5, 1.5, 0.05, C.RUG_RIM, { at: [-8.6, 0.05, 4.6] });
  solid.tube(1.3, 1.3, 0.07, C.SOFA, { at: [-8.6, 0.05, 4.6] });
  addBush(solid, -6.6, -6.4);
  addBush(solid, -11.4, 3.2);
  // 부엌
  solid.box([30, 0.04, 60], C.RUG, { at: [20.4, 0.01, 6] }, 0.01);
  for (let i = -6; i <= 8; i += 1) {
    const z = i * 1.6;
    solid.box([30, 0.02, 0.05], C.RUG_RIM, { at: [20.4, 0.035, z] }, 0.005);
  }
  for (let i = 0; i < 9; i += 1) {
    const x = 6.4 + i * 1.6;
    solid.box([0.05, 0.02, 60], C.RUG_RIM, { at: [x, 0.035, 6] }, 0.005);
  }
  solid.tube(0.3, 0.5, 1, C.TRIM, { at: [9, 0.5, 0.6] });
  solid.tube(1.7, 1.7, 0.16, C.TRIM, { at: [9, 1.05, 0.6] });
  solid.tube(0.5, 0.36, 0.3, C.CUSHION, { at: [9, 1.28, 0.6] });
  for (const [x, z] of [
    [9, 2.9],
    [9, -1.7],
    [11.4, 0.6],
  ] as const)
    solid.tube(0.55, 0.45, 0.6, C.SOFA_DARK, { at: [x, 0.32, z] });
  solid.box([5, 1.3, 1.4], C.TRIM, { at: [8.8, 0.67, -5.6] }, 0.08);
  solid.box([5.1, 0.14, 1.5], C.CRATE, { at: [8.8, 1.38, -5.6] }, 0.05);
  solid.tube(0.42, 0.42, 0.5, C.POT, { at: [7.6, 1.7, -5.6] });
  solid.tube(0.4, 0.5, 0.6, C.SKY, { at: [9.6, 1.75, -5.6] });
  addBush(solid, 7, 6);
  return solid.mesh(material);
}

function addBush(solid: Solid, x: number, z: number) {
  solid.tube(0.55, 0.4, 0.8, C.POT, { at: [x, 0.42, z] });
  solid.ball(0.8, C.LEAF, { at: [x, 1.3, z] });
  const top = x + 0.2;
  solid.ball(0.55, C.LEAF, { at: [top, 2, z] });
}

// 방의 옆벽(잘라 낸 낮은 벽과 흰 걸레받이)과 화면 앞쪽의 문턱. halfWide·halfDeep: 화면에서 본 방의 반 너비·반 깊이, thick: 옆벽의 두께
function buildWalls(
  halfWide: number,
  halfDeep: number,
  thick: number,
  material: THREE.MeshStandardMaterial,
): Lump {
  const solid = new Solid(),
    long = FLOOR_REACH / 2,
    middle = long / 2 - halfDeep,
    inner = halfWide + WALL_GAP,
    wallX = inner + thick / 2,
    skirtX = inner - 0.03,
    sill = halfWide * 2 + WALL_GAP * 2,
    sillZ = halfDeep + 0.2;
  // 벽은 뒷벽의 허리 아래 띠와 같은 색·같은 키로, 윗면만 밝게 — 잘라 낸 벽으로 읽힌다
  for (const side of [-1, 1]) {
    const x = side * wallX,
      wallY = WALL_TALL / 2,
      capY = WALL_TALL + 0.04;
    solid.box([thick, WALL_TALL, long], C.WALL_BAND, { at: [x, wallY, middle] });
    solid.box([thick, 0.08, long], C.CURB, { at: [x, capY, middle] }, 0.02);
    solid.box(
      [0.1, SKIRT_TALL, long],
      C.TRIM,
      { at: [side * skirtX, SKIRT_TALL / 2, middle] },
      0.03,
    );
  }
  solid.box([sill, 0.09, 0.2], C.CURB, { at: [0, 0.03, sillZ] }, 0.04);
  // 벽의 그림자가 가장자리 칸의 먼지를 덮지 않게 그림자는 드리우지 않는다
  return solid.mesh(material, false);
}

// 가구 칸을 네모들로 묶는다: 오른쪽으로 늘이고, 그 너비 그대로 아래로 늘인다
function blocksOf(room: Room): Block[] {
  const seen = new Set<number>(),
    blocks: Block[] = [];
  const isFree = (x: number, y: number) => {
    const cell = cellAt(x, y);
    return x < COLS && y < ROWS && room.furniture[cell] && !seen.has(cell);
  };
  const isRowFree = (x: number, y: number, wide: number) => {
    for (let k = 0; k < wide; k += 1) {
      const at = x + k;
      if (!isFree(at, y)) return false;
    }
    return true;
  };
  for (let cell = 0; cell < COLS * ROWS; cell += 1) {
    const x = xOf(cell),
      y = yOf(cell);
    if (!isFree(x, y)) continue;
    let wide = 1,
      tall = 1,
      right = x + 1,
      below = y + 1;
    while (isFree(right, y)) {
      wide += 1;
      right += 1;
    }
    while (isRowFree(x, below, wide)) {
      tall += 1;
      below += 1;
    }
    for (let row = y; row < below; row += 1)
      for (let column = x; column < right; column += 1) {
        const taken = cellAt(column, row);
        seen.add(taken);
      }
    blocks.push({ x, y, wide, tall });
  }
  return blocks;
}

// 네모의 크기대로 가구 하나: 긴 것은 낮은 책장, 두 칸 네모는 둥근 탁자, 더 큰 것은 넓은 평상(한 칸짜리는 받은 장난감이 놓인다)
function buildPiece(solid: Solid, { x, y, wide, tall }: Block) {
  const cx = worldX(x) + (wide - 1) / 2,
    cz = worldZ(y) + (tall - 1) / 2,
    area = wide * tall,
    width = wide - 0.16,
    depth = tall - 0.16,
    middle = LOW / 2;
  if (area === 1) return;
  if (wide === 1 || tall === 1) {
    solid.box([width, LOW, depth], C.CRATE, { at: [cx, middle, cz] }, 0.1);
    const count = area * 2,
      isAlong = wide > tall;
    for (let k = 0; k < count; k += 1) {
      const along = (k + 0.5) / count - 0.5,
        height = 0.2 + ((k * 7) % 3) * 0.05,
        bx = isAlong ? cx + along * (width - 0.2) : cx,
        bz = isAlong ? cz : cz + along * (depth - 0.2),
        by = LOW + height / 2,
        size: [number, number, number] = isAlong ? [0.3, height, 0.5] : [0.5, height, 0.3],
        color = C.BOOKS[k % C.BOOKS.length];
      solid.box(size, color, { at: [bx, by, bz] }, 0.03);
    }
    return;
  }
  if (area === 4) {
    const stem = LOW - 0.1,
      cupX = cx + 0.3,
      cupY = LOW + 0.17,
      cupZ = cz - 0.1,
      matX = cx - 0.3,
      matY = LOW + 0.07,
      matZ = cz + 0.25;
    solid.tube(0.3, 0.45, stem, C.TABLE, { at: [cx, 0.16, cz] });
    solid.tube(0.92, 0.92, 0.12, C.TABLE_TOP, { at: [cx, LOW, cz] });
    solid.tube(0.16, 0.13, 0.22, C.TRIM, { at: [cupX, cupY, cupZ] });
    solid.tube(0.3, 0.3, 0.03, C.CUSHION, { at: [matX, matY, matZ] });
    return;
  }
  const topWide = width - 0.3,
    topDeep = depth - 0.3;
  solid.box([width, LOW, depth], C.TABLE, { at: [cx, middle, cz] }, 0.14);
  solid.box([topWide, 0.1, topDeep], C.TABLE_TOP, { at: [cx, LOW, cz] }, 0.05);
}

// 충전대: 청소기가 올라앉는 받침과 낮은 뒤판
function buildDock(solid: Solid, cell: number) {
  const x = cellX(cell),
    z = cellZ(cell),
    plateZ = z + 0.46,
    lightZ = z + 0.38;
  solid.tube(0.5, 0.52, 0.05, C.DOCK, { at: [x, 0.025, z] });
  solid.box([0.9, 0.32, 0.14], C.DOCK_DARK, { at: [x, 0.16, plateZ] }, 0.06);
  solid.ball(0.06, C.BOT_LIGHT, { at: [x, 0.3, lightZ] });
}

// 소파 자리에 받은 모델을 놓는다: 소파, 찻상의 찻주전자와 마카롱
function furnishLounge(lounge: THREE.Group, props: Props) {
  const sofa = fitProp(props, "sofa", { wide: SOFA_WIDE, yaw: SOFA_FRONT }),
    snack = fitProp(props, "macaron", { wide: 0.55 }),
    pot = fitProp(props, "teapot", { wide: 1.1 }),
    [x, y, z] = TEA;
  sofa.position.set(0, 0.3, -2.3);
  snack.position.set(x, y, z);
  snack.position.x += 0.42;
  snack.position.z += 0.3;
  pot.position.set(x, y, z);
  pot.position.x -= 0.2;
  pot.position.z -= 0.15;
  lounge.add(sofa, snack, pot);
}

// 소파 자리의 도형들: 단, 벽과 창, 스탠드와 화분, 찻상
function buildLounge(material: THREE.MeshStandardMaterial): Lump {
  const solid = new Solid(),
    [teaX, teaY, teaZ] = TEA,
    trayY = teaY - 0.05,
    legTall = teaY - 0.4,
    legY = teaY / 2 + 0.1;
  solid.box([70, 0.3, 4.6], C.STEP, { at: [0, 0.15, -2.4] }, 0.1);
  solid.box([70, 9, 0.4], C.WALL, { at: [0, 4.5, -4.8] });
  solid.box([70, 1.6, 0.5], C.WALL_BAND, { at: [0, 1.1, -4.78] });
  solid.box([4.2, 3.2, 0.2], C.TRIM, { at: [-2.6, 5.6, -4.6] });
  solid.box([3.8, 2.8, 0.22], C.SKY, { at: [-2.6, 5.6, -4.58] });
  solid.box([0.14, 2.8, 0.26], C.TRIM, { at: [-2.6, 5.6, -4.58] });
  solid.box([3.8, 0.14, 0.26], C.TRIM, { at: [-2.6, 5.6, -4.58] });
  solid.ball(0.5, C.CUSHION, { at: [-1.5, 6.3, -4.55], size: [1, 1, 0.2] });
  solid.tube(0.95, 0.95, 0.1, C.TABLE_TOP, { at: [teaX, trayY, teaZ] });
  solid.tube(0.2, 0.4, legTall, C.TABLE, { at: [teaX, legY, teaZ] });
  solid.tube(0.5, 0.6, 0.12, C.DOCK, { at: [LAMP_X, 0.36, BEHIND] });
  solid.tube(0.06, 0.06, 4.6, C.DOCK, { at: [LAMP_X, 2.6, BEHIND] });
  solid.cone(0.9, 1.1, C.CUSHION, { at: [LAMP_X, 5.2, BEHIND] });
  solid.tube(0.6, 0.45, 0.9, C.POT, { at: [-4.8, 0.75, BEHIND] });
  solid.ball(0.7, C.LEAF, { at: [-5, 1.7, BEHIND], size: [1, 1.3, 1] });
  solid.ball(0.6, C.LEAF, { at: [-4.5, 2.1, -3.6], size: [1, 1.4, 1] });
  solid.ball(0.5, C.LEAF, { at: [-4.9, 2.7, -3.8], size: [1, 1.4, 1] });
  return solid.mesh(material);
}

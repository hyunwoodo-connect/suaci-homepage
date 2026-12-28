import * as THREE from "three";

import { cellX, cellZ, worldX, worldZ } from "./fit";
import * as C from "./palette";
import type { Props } from "./props";
import { fitProp } from "./props";
import type { Room } from "./room";
import { cellAt, COLS, ROWS, xOf, yOf } from "./room";
import type { Lump } from "./solid";
import { drawTexture, Solid, toyMaterial } from "./solid";

// 거실: 나무 바닥과 러그, 방을 두른 낮은 턱, 판마다 바뀌는 낮은 가구·장난감과 충전대, 그리고 방 바깥의 소파 자리(단 위의 소파·창·스탠드).
// 소파와 장난감·찻주전자·마카롱은 받은 모델이고, 벽·바닥·책장·탁자는 도형으로 짠다. 가구는 낮다 — 비스듬히 내려다보는 화면에서 뒤 칸의 먼지를 가리지 않게

/** 소파 자리 안의 자리들(소파 자리 기준: 원점은 방의 가장자리 한가운데, −z 가 방 바깥) */
export const SEAT_HEIGHT = 1.5,
  SEAT_X = -1.1,
  SEAT_Z = -1.75,
  PERCH: readonly [number, number, number] = [3.4, 0.3, -0.5];
/** 찻상 위(소파 자리 기준) */
const TEA: readonly [number, number, number] = [-4.3, 1.1, -0.9];
/** 받은 소파의 너비와, 그 앞을 +z 로 돌리는 각 */
const SOFA_WIDE = 7.4,
  SOFA_FRONT = -Math.PI / 2;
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
  private readonly toys = new THREE.Group();

  constructor(private readonly props: Props) {
    this.floorMap = planks();
    const floorMaterial = new THREE.MeshStandardMaterial({ map: this.floorMap, roughness: 0.7 }),
      floorShape = new THREE.PlaneGeometry(COLS, ROWS),
      floor = new THREE.Mesh(floorShape, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    const base = new Solid();
    base.box([60, 0.4, 60], C.STEP, { at: [0, -0.22, 0] });
    base.tube(2.7, 2.7, 0.03, C.RUG_RIM, { at: [0, 0.015, 0] });
    base.tube(2.45, 2.45, 0.04, C.RUG, { at: [0, 0.02, 0] });
    const wide = COLS + 0.6,
      deep = ROWS + 0.6,
      edgeX = COLS / 2 + 0.15,
      edgeZ = ROWS / 2 + 0.15;
    base.box([wide, 0.3, 0.3], C.CURB, { at: [0, 0.13, -edgeZ] });
    base.box([wide, 0.3, 0.3], C.CURB, { at: [0, 0.13, edgeZ] });
    base.box([0.3, 0.3, deep], C.CURB, { at: [-edgeX, 0.13, 0] });
    base.box([0.3, 0.3, deep], C.CURB, { at: [edgeX, 0.13, 0] });
    const ground = base.mesh(this.matte, false);
    const lounge = buildLounge(this.glossy);
    this.fixed.push(ground, lounge);
    this.lounge.add(lounge);
    furnishLounge(this.lounge, props);
    this.root.add(ground, this.lounge, this.toys);
    this.turn(false);
  }

  /** 소파 자리를 화면 뒤쪽으로 옮긴다: 세운 폰은 방의 위, 눕힌 화면은 방의 오른쪽 */
  turn(isTurned: boolean) {
    const edgeX = COLS / 2 + 0.3,
      edgeZ = ROWS / 2 + 0.3;
    if (isTurned) this.lounge.position.set(edgeX, 0, 0);
    else this.lounge.position.set(0, 0, -edgeZ);
    this.lounge.rotation.y = isTurned ? -Math.PI / 2 : 0;
    this.lounge.updateMatrixWorld(true);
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
  map.anisotropy = 4;
  return map;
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
  solid.tube(0.5, 0.6, 0.12, C.DOCK, { at: [5.4, 0.36, -2.6] });
  solid.tube(0.06, 0.06, 4.6, C.DOCK, { at: [5.4, 2.6, -2.6] });
  solid.cone(0.9, 1.1, C.CUSHION, { at: [5.4, 5.2, -2.6] });
  solid.tube(0.6, 0.45, 0.9, C.POT, { at: [-5.4, 0.75, -2.8] });
  solid.ball(0.7, C.LEAF, { at: [-5.6, 1.7, -2.8], size: [1, 1.3, 1] });
  solid.ball(0.6, C.LEAF, { at: [-5.1, 2.1, -2.7], size: [1, 1.4, 1] });
  solid.ball(0.5, C.LEAF, { at: [-5.5, 2.7, -2.9], size: [1, 1.4, 1] });
  return solid.mesh(material);
}

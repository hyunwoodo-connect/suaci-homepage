import * as THREE from "three";

import type { Plan } from "./layout";
import {
  CARDBOARD,
  CARDBOARD_DARK,
  FLOOR,
  FLOOR_LINE,
  LABEL,
  RUG,
  RUG_EDGE,
  TAPE,
} from "./palette";
import { block, piece, scrap, weld } from "./solid";

// 방: 볕 드는 마루, 둥근 러그, 막 뜯은 택배 상자, 뽁뽁이를 받친 골판지. 다 터뜨린 판은 구겨져 한 장씩 쌓인다

/** 상자의 크기(m) */
const BOX_SIZE = { wide: 0.34, tall: 0.2, deep: 0.28 };
/** 다 쓴 판이 쌓이는 최대 장수 */
const PILE_MAX = 12;
/** 골판지의 두께와, 윗면이 0 에 오게 내린 만큼(m) */
const SLAB_THICK = 0.014,
  SLAB_SINK = -SLAB_THICK / 2;
/** 고양이가 상자 안에 앉는 높이(m) */
const BOX_SEAT = BOX_SIZE.tall * 0.42;
const QUARTER = Math.PI / 2;
/** 상자 안에 남은 뽁뽁이의 색 */
const STUFFING = "#f4fbff";

/** 방 */
export class Room {
  /** 바닥에 놓인 것들: 마루·러그·상자·더미 */
  readonly ground = new THREE.Group();
  /** 뽁뽁이를 받친 골판지(비스듬히 선 판에 붙인다) */
  readonly slab: THREE.Mesh;
  private readonly box: THREE.Group;
  private readonly bits: THREE.Mesh;
  private readonly pile: THREE.InstancedMesh;
  private readonly pileAt = new THREE.Vector3();
  private readonly spent: THREE.Color[] = [];

  constructor() {
    const planks = floorTexture();
    const floorMaterial = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.75 });
    const plane = new THREE.PlaneGeometry(16, 16);
    const floor = new THREE.Mesh(plane, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.box = buildBox();
    this.bits = buildBits();
    const panel = new THREE.BoxGeometry(1, SLAB_THICK, 1);
    panel.translate(0, SLAB_SINK, 0);
    const cardboard = new THREE.MeshStandardMaterial({ color: CARDBOARD, roughness: 0.85 });
    this.slab = new THREE.Mesh(panel, cardboard);
    this.slab.castShadow = true;
    this.slab.receiveShadow = true;
    const lump = new THREE.IcosahedronGeometry(0.11, 1);
    crumple(lump);
    const wrap = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    this.pile = new THREE.InstancedMesh(lump, wrap, PILE_MAX);
    this.pile.count = 0;
    this.pile.castShadow = true;
    this.pile.receiveShadow = true;
    this.pile.frustumCulled = false;
    const rug = buildRug();
    this.ground.add(floor, rug, this.box, this.bits, this.pile);
  }

  /** 상자의 입구(고양이가 들어가 앉는 자리, m) */
  readonly boxTop = new THREE.Vector3();

  /** 화면 모양이 바뀌었다 — 상자·더미·골판지를 새 자리에 */
  arrange(plan: Plan) {
    this.box.position.set(plan.box.x, 0, plan.box.z);
    this.box.rotation.y = plan.box.turn;
    this.boxTop.set(plan.box.x, BOX_SEAT, plan.box.z);
    this.slab.scale.set(plan.slab.wide, 1, plan.slab.deep);
    this.pileAt.set(plan.pile.x, 0, plan.pile.z);
    const rollX = plan.seat.x - 0.42,
      rollZ = plan.seat.z + 0.12;
    this.bits.position.set(rollX, 0, rollZ);
    this.restack();
  }

  /** 다 쓴 판 한 장을 구겨서 쌓는다 */
  stack(color: THREE.Color) {
    this.spent.push(color);
    this.restack();
  }

  /** 쌓인 판을 치운다(한 번 더) */
  reset() {
    this.spent.length = 0;
    this.pile.count = 0;
  }

  dispose() {
    scrap(this.ground);
    scrap(this.slab);
  }

  /* ─── 내부 ─────────────────────────── */

  private restack() {
    const shown = this.spent.slice(-PILE_MAX);
    shown.forEach((color, index) => {
      const column = index % 3,
        level = (index - column) / 3;
      const x = this.pileAt.x + (column - 1) * 0.13 + level * 0.03,
        y = 0.06 + level * 0.08,
        z = this.pileAt.z + (column % 2) * 0.09 - level * 0.02;
      const pitch = index * 1.3,
        yaw = index * 2.1,
        roll = index * 0.7;
      const spin = new THREE.Euler(pitch, yaw, roll),
        turn = new THREE.Quaternion().setFromEuler(spin),
        at = new THREE.Vector3(x, y, z),
        size = new THREE.Vector3(1, 0.62, 0.9);
      const matrix = new THREE.Matrix4().compose(at, turn, size);
      this.pile.setMatrixAt(index, matrix);
      this.pile.setColorAt(index, color);
    });
    this.pile.count = shown.length;
    this.pile.instanceMatrix.needsUpdate = true;
    if (this.pile.instanceColor) this.pile.instanceColor.needsUpdate = true;
  }
}

/* ─── 조각 ─────────────────────────── */

// 마루 널: 겨자색 바탕에 널 사이의 금과 옅은 결
function floorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = FLOOR;
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 4; row += 1) {
      const y = row * 128;
      ctx.fillStyle = row % 2 === 0 ? "rgba(255,236,170,0.16)" : "rgba(214,140,20,0.1)";
      ctx.fillRect(0, y, 512, 128);
      ctx.fillStyle = FLOOR_LINE;
      ctx.fillRect(0, y, 512, 5);
      const seam = (row * 197) % 512;
      ctx.fillRect(seam, y, 5, 128);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 10);
  texture.anisotropy = 4;
  return texture;
}

// 러그: 한가운데 깔린 둥근 청록(밝은 방울이 또렷이 보이게)과 밝은 테두리
function buildRug(): THREE.Mesh {
  const edge = new THREE.CylinderGeometry(1.2, 1.2, 0.004, 64),
    field = new THREE.CylinderGeometry(1.14, 1.14, 0.007, 64);
  const parts = [piece(edge, RUG_EDGE, [0, 0.002, 0]), piece(field, RUG, [0, 0.0035, 0])];
  const mesh = weld(parts, 0.95);
  mesh.castShadow = false;
  mesh.position.set(0, 0, -0.25);
  return mesh;
}

// 막 뜯은 상자: 네 벽과 벌어진 날개, 뜯긴 테이프, 송장, 안에서 삐져나온 뽁뽁이
function buildBox(): THREE.Group {
  const { wide, tall, deep } = BOX_SIZE;
  const thick = 0.012;
  const halfWide = wide / 2,
    halfDeep = deep / 2,
    middle = tall / 2;
  const walls = [
    block([wide, thick, deep], CARDBOARD_DARK, [0, 0.006, 0]),
    block([wide, tall, thick], CARDBOARD, [0, middle, halfDeep]),
    block([wide, tall, thick], CARDBOARD, [0, middle, -halfDeep]),
    block([thick, tall, deep], CARDBOARD, [halfWide, middle, 0]),
    block([thick, tall, deep], CARDBOARD, [-halfWide, middle, 0]),
  ];
  // 날개 넷: 바깥으로 젖혀져 있다
  const flap = deep * 0.5,
    lift = tall + flap * 0.2,
    sideOut = halfWide + flap * 0.42,
    frontOut = halfDeep + flap * 0.42;
  const flaps = [
    block([wide, thick, flap], CARDBOARD, [0, lift, frontOut], [0.5, 0, 0]),
    block([wide, thick, flap], CARDBOARD, [0, lift, -frontOut], [-0.62, 0, 0]),
    block([flap, thick, deep], CARDBOARD, [sideOut, lift, 0], [0, 0, -0.55]),
    block([flap, thick, deep], CARDBOARD, [-sideOut, lift, 0], [0, 0, 0.7]),
  ];
  // 앞면: 뜯긴 테이프와 송장(글자 두 줄)
  const front = halfDeep + 0.007,
    tapeTall = tall * 0.55,
    tapeAt = tall * 0.72,
    labelAt = tall * 0.42,
    lineAt = tall * 0.5;
  const marks = [
    block([0.05, tapeTall, 0.002], TAPE, [0, tapeAt, front]),
    block([0.13, 0.085, 0.002], LABEL, [-0.07, labelAt, front]),
    block([0.09, 0.008, 0.003], CARDBOARD_DARK, [-0.08, lineAt, front]),
    block([0.06, 0.008, 0.003], CARDBOARD_DARK, [-0.095, labelAt, front]),
  ];
  const pieces = [...walls, ...flaps, ...marks];
  const box = weld(pieces, 0.8);
  // 안에 남은 뽁뽁이 뭉치: [옆, 높이(상자 키의 몇 배), 앞뒤, 크기]
  const lumps: readonly (readonly [number, number, number, number])[] = [
    [-0.07, 0.92, 0.02, 0.085],
    [0.06, 0.98, -0.03, 0.095],
    [0.0, 0.84, 0.07, 0.07],
  ];
  const stuffing = lumps.map(([x, level, z, size]) => {
    const lump = new THREE.IcosahedronGeometry(size, 1);
    crumple(lump);
    const y = tall * level;
    return piece(lump, STUFFING, [x, y, z]);
  });
  const wrap = weld(stuffing, 0.3);
  const group = new THREE.Group();
  group.add(box, wrap);
  return group;
}

// 굴러다니는 테이프 한 롤
function buildBits(): THREE.Mesh {
  const roll = new THREE.TorusGeometry(0.036, 0.016, 10, 24),
    core = new THREE.CylinderGeometry(0.024, 0.024, 0.03, 16, 1, true);
  const parts = [
    piece(roll, TAPE, [0, 0.017, 0], [QUARTER, 0, 0]),
    piece(core, CARDBOARD, [0, 0.017, 0]),
  ];
  return weld(parts, 0.5);
}

// 덩어리를 구긴다 — 점마다 들쭉날쭉(같은 자리의 점은 같이 움직여 틈이 벌어지지 않는다)
function crumple(geometry: THREE.BufferGeometry) {
  const position = geometry.attributes.position;
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const grain = point.x * 61.3 + point.y * 47.7 + point.z * 53.9,
      wave = Math.sin(grain);
    const bump = 1 + wave * 0.16;
    point.multiplyScalar(bump);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
}

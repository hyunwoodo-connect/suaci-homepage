import * as THREE from "three";

import { Solid } from "@/lib/game-kit/solid";

import type { Lane } from "./course";
import { spotOn } from "./course";

// 통로 양쪽의 진열대. 카메라에서 먼 쪽은 높은 진열대, 가까운 쪽은 낮은 매대라 길을 가리지 않는다.
// 1m 짜리 조각을 이어 붙이고, 다른 통로와 겹치는 곳은 비운다

/** 통로 폭과 진열대 앞면 사이의 틈 · 진열대의 두께 */
export const GAP = 0.3,
  DEPTH = 0.55;
/** 높은 진열대의 키 */
export const TALL = 1.02;
const MOST = 90;
const TINTS = ["#ffffff", "#fff0d8", "#dff3ff", "#c9c6f2"] as const;
/** 불이 꺼진 통로의 빛깔 */
export const DARK = "#4d4b86";
const WARES = [
  ["#ff7f6e", "#ffd35c", "#8ed66b", "#ffb0c8", "#fff4df"],
  ["#ff9fc4", "#ffcf4d", "#9b86f0", "#ff7f5e", "#7fd8ff"],
  ["#7fd8ff", "#caf15e", "#ffffff", "#ff8fa3", "#ffe27a"],
] as const;

/** 줄지어 선 조각 하나 */
interface Piece {
  x: number;
  z: number;
  yaw: number;
  wide: number;
}

/** 진열대가 서는 줄: 통로를 따라 from~to, 옆으로 at 만큼 */
interface Row {
  lane: Lane;
  from: number;
  to: number;
  isFar: boolean;
}

/** 진열대 모두 */
export class Racks {
  readonly root = new THREE.Group();
  private readonly tall: THREE.InstancedMesh[] = [];
  private readonly low: THREE.InstancedMesh[] = [];
  private readonly spot = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  /** 박혀서 흔들리는 조각들 */
  private shaken: { mesh: THREE.InstancedMesh; index: number; piece: Piece }[] = [];
  private readonly pieces = new Map<THREE.InstancedMesh, Piece[]>();
  private rocked = 9;
  private darkTo = 0;

  constructor(toy: THREE.Material) {
    for (const wares of WARES) {
      const high = tallShape(wares),
        short = lowShape(wares),
        tall = this.stand(high, toy),
        low = this.stand(short, toy);
      this.tall.push(tall);
      this.low.push(low);
    }
  }

  /** 통로들에 맞춰 다시 세운다. darkTo 보다 앞선 통로는 불이 꺼졌다 */
  build(lanes: readonly Lane[], darkTo: number) {
    this.darkTo = darkTo;
    this.shaken = [];
    const all = [...this.tall, ...this.low];
    for (const mesh of all) {
      mesh.count = 0;
      this.pieces.set(mesh, []);
    }
    for (const lane of lanes)
      for (const row of rowsOf(lane, lanes))
        for (const [from, to] of openParts(row, lanes)) this.line(row, from, to);
    for (const mesh of all) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** 그 자리에서 가까운 진열대가 흔들린다 */
  rock(at: THREE.Vector3) {
    this.rocked = 0;
    this.shaken = [];
    for (const [mesh, pieces] of this.pieces)
      for (const [index, piece] of pieces.entries()) {
        const dx = piece.x - at.x,
          dz = piece.z - at.z,
          far = Math.hypot(dx, dz);
        if (far < 1.7) this.shaken.push({ mesh, index, piece });
      }
  }

  update(dt: number) {
    if (this.rocked > 1) return;
    this.rocked += dt;
    const phase = this.rocked * 22,
      left = 1 - this.rocked / 0.8,
      calm = Math.max(0, left),
      nod = Math.sin(phase) * calm * calm * 0.1;
    for (const { mesh, index, piece } of this.shaken) {
      this.set(mesh, index, piece, nod);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of [...this.tall, ...this.low]) mesh.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private stand(solid: Solid, toy: THREE.Material): THREE.InstancedMesh {
    const { geometry } = solid.mesh(toy),
      mesh = new THREE.InstancedMesh(geometry, toy, MOST);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.root.add(mesh);
    return mesh;
  }

  // 줄 하나를 1m 안팎의 조각으로 채운다
  private line(row: Row, from: number, to: number) {
    const { lane, isFar } = row,
      long = to - from,
      whole = Math.round(long),
      count = Math.max(1, whole),
      wide = long / count,
      side = isFar ? 1 : -1,
      off = side * (lane.half + GAP + DEPTH / 2),
      // 높은 것은 길을 보고, 낮은 것도 길을 본다
      far = lane.dir === 0 ? 0 : -Math.PI / 2,
      near = lane.dir === 0 ? Math.PI : Math.PI / 2;
    for (let i = 0; i < count; i += 1) {
      const along = from + wide * (i + 0.5),
        [u, v] = spotOn(lane, along, off),
        look = (lane.id * 5 + i * 2 + (isFar ? 0 : 1)) % WARES.length,
        meshes = isFar ? this.tall : this.low,
        yaw = isFar ? far : near;
      this.add(meshes[look], { x: u, z: -v, yaw, wide }, lane);
    }
  }

  private add(mesh: THREE.InstancedMesh, piece: Piece, lane: Lane) {
    const index = mesh.count;
    if (index >= MOST) return;
    mesh.count = index + 1;
    this.set(mesh, index, piece, 0);
    const color = lane.id < this.darkTo ? DARK : TINTS[lane.zone];
    this.tint.set(color);
    mesh.setColorAt(index, this.tint);
    this.pieces.get(mesh)?.push(piece);
  }

  private set(mesh: THREE.InstancedMesh, index: number, piece: Piece, nod: number) {
    const { spot } = this;
    spot.position.set(piece.x, 0, piece.z);
    spot.rotation.set(nod, piece.yaw, 0, "YXZ");
    spot.scale.set(piece.wide, 1, 1);
    spot.updateMatrix();
    mesh.setMatrixAt(index, spot.matrix);
  }
}

/** 바닥의 네모: [u 처음, u 끝, v 처음, v 끝] */
export type Rect = readonly [number, number, number, number];

/** 그 줄이 차지하는 바닥의 네모 — 뚫림을 재는 테스트도 읽는다 */
export function rackRects(lanes: readonly Lane[]): Rect[] {
  const rects: Rect[] = [];
  for (const lane of lanes)
    for (const row of rowsOf(lane, lanes))
      for (const [from, to] of openParts(row, lanes)) {
        const rect = rowRect(row, from, to);
        rects.push(rect);
      }
  return rects;
}

/* ─── 내부 ─────────────────────────── */

// 통로 하나의 양쪽 줄. 앞뒤 모서리에서 옆 통로의 줄과 겹치지 않게 물리거나 늘인다
function rowsOf(lane: Lane, lanes: readonly Lane[]): Row[] {
  const { turn, straight, length } = lane,
    isFromStraight = lanes.some((one) => one.straight === lane && one.turn !== null),
    isFirst = lane.id === 0,
    before = lane.back + GAP,
    next = turn ?? straight;
  if (!next) return [];
  // 곧장 합쳐지는 통로는 옆에서 들어오는 통로의 바깥 줄 앞에서 멈춘다
  const isMerging = !turn,
    after = isMerging ? next.back + GAP : next.half + GAP,
    farFrom = isFromStraight ? before + DEPTH : -before,
    nearFrom = before + DEPTH,
    farTo = isMerging ? length - after - DEPTH : length - after,
    nearTo = isMerging ? length - after - DEPTH : length + after + DEPTH;
  const from = isFirst ? -6 : farFrom,
    nearStart = isFirst ? -6 : nearFrom;
  return [
    { lane, from, to: farTo, isFar: true },
    { lane, from: nearStart, to: nearTo, isFar: false },
  ];
}

function rowRect(row: Row, from: number, to: number): Rect {
  const { lane } = row,
    side = row.isFar ? 1 : -1,
    inner = side * (lane.half + GAP),
    outer = side * (lane.half + GAP + DEPTH),
    a = spotOn(lane, from, inner),
    b = spotOn(lane, to, outer);
  return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
}

// 줄에서 다른 통로가 지나가는 자리를 도려낸다
function openParts(row: Row, lanes: readonly Lane[]): [number, number][] {
  let parts: [number, number][] = [[row.from, row.to]];
  const mine = rowRect(row, row.from, row.to),
    axis = row.lane.dir === 0 ? 0 : 2,
    cross = 2 - axis,
    origin = row.lane.start[row.lane.dir];
  for (const lane of lanes) {
    if (lane === row.lane) continue;
    const rect = laneRect(lane);
    if (rect[cross] >= mine[cross + 1] - 0.01 || rect[cross + 1] <= mine[cross] + 0.01) continue;
    const from = rect[axis] - origin,
      to = rect[axis + 1] - origin;
    parts = parts.flatMap(([a, b]): [number, number][] => {
      if (to <= a || from >= b) return [[a, b]];
      return [
        [a, Math.min(b, from)],
        [Math.max(a, to), b],
      ];
    });
  }
  return parts.filter(([a, b]) => b - a > 0.12);
}

// 통로가 비워야 하는 바닥: 들어오는 모서리부터 나가는 모서리까지, 진열대와의 틈까지
function laneRect(lane: Lane): Rect {
  const next = lane.turn,
    ahead = next ? next.half + GAP : 0,
    wide = lane.half + GAP,
    from = -lane.back - GAP,
    to = lane.length + ahead,
    a = spotOn(lane, from, -wide),
    b = spotOn(lane, to, wide);
  return [a[0], b[0], a[1], b[1]];
}

function tallShape(wares: readonly string[]): Solid {
  const back = -DEPTH / 2 + 0.04,
    half = TALL / 2,
    lip = DEPTH / 2 - 0.02,
    inner = DEPTH - 0.06,
    cap = DEPTH - 0.05,
    board = "#fff6ea",
    solid = new Solid()
      .box([1, TALL, 0.07], "#f3e3d0", { at: [0, half, back] }, 0.02)
      .box([1, 0.14, DEPTH], "#ffb38a", { at: [0, 0.07, 0] }, 0.03);
  for (const [level, y] of [0.14, 0.44, 0.74].entries()) {
    const edge = y - 0.02;
    if (level > 0) solid.box([1, 0.035, inner], board, { at: [0, edge, 0] }, 0.012);
    const color = wares[level % wares.length],
      other = wares[(level + 2) % wares.length];
    for (let i = 0; i < 5; i += 1) {
      const x = -0.4 + i * 0.2,
        paint = i < 3 ? color : other,
        isRound = (level + (i < 3 ? 0 : 1)) % 2 === 0,
        tall = 0.19 + ((i * 7 + level * 3) % 4) * 0.014,
        middle = y + tall / 2;
      if (isRound) {
        const can = new THREE.CylinderGeometry(0.075, 0.08, tall, 9);
        solid.add(can, paint, { at: [x, middle, 0.1] });
        const lid = new THREE.CylinderGeometry(0.05, 0.075, 0.03, 9),
          top = y + tall + 0.012;
        solid.add(lid, "#ffffff", { at: [x, top, 0.1] });
      } else {
        const pack = new THREE.BoxGeometry(0.165, tall, 0.2),
          short = tall * 0.4,
          label = new THREE.BoxGeometry(0.1, short, 0.206);
        solid.add(pack, paint, { at: [x, middle, 0.1] });
        solid.add(label, "#fffaf0", { at: [x, middle, 0.1] });
      }
    }
    // 값표 띠
    solid.box([1, 0.045, 0.02], "#caf15e", { at: [0, edge, lip] }, 0.008);
  }
  // 위에는 창고에서 내온 상자들
  const cartons = [
    [-0.27, 0.42, 0.2, wares[1]],
    [0.12, 0.3, 0.15, "#e8b887"],
    [0.38, 0.2, 0.22, wares[3 % wares.length]],
  ] as const;
  for (const [x, wide, tall, color] of cartons) {
    const y = TALL + tall / 2,
      tape = TALL + tall,
      strip = wide * 0.22;
    solid
      .box([wide, tall, 0.38], color, { at: [x, y, -0.02] }, 0.025)
      .box([strip, 0.012, 0.385], "#fff6ea", { at: [x, tape, -0.02] }, 0.004);
  }
  const top = TALL - 0.01;
  return solid.box([1, 0.05, cap], board, { at: [0, top, 0] }, 0.02);
}

function lowShape(wares: readonly string[]): Solid {
  const solid = new Solid()
    .box([1, 0.34, DEPTH], "#ffb38a", { at: [0, 0.17, 0] }, 0.04)
    .box([1, 0.05, DEPTH], "#fff6ea", { at: [0, 0.35, 0] }, 0.02);
  for (let i = 0; i < 10; i += 1) {
    const x = -0.4 + (i % 5) * 0.2,
      z = i < 5 ? -0.12 : 0.12,
      pair = (i % 5) / 2,
      row = i < 5 ? 0 : 1,
      group = Math.floor(pair) + row,
      paint = wares[group % wares.length],
      fruit = new THREE.SphereGeometry(0.095, 9, 7);
    solid.add(fruit, paint, { at: [x, 0.42, z] });
  }
  return solid;
}

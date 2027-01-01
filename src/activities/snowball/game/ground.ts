import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp } from "@/lib/game-kit/maths";

import type { Field } from "./field";
import { CELL, COLS, ROWS } from "./field";
import type { Town } from "./town";
import { EDGE } from "./town";

// 눈밭의 그림: 지나간 길이 정말로 파인다. 눈이 얇을수록 푸르고, 다 녹으면 풀과 찻길이 드러난다

/** 눈이 다 있을 때와 하나도 없을 때의 높이 차이(m) */
const DEEP = 0.15;
const FRESH = new THREE.Color("#fbfcff"),
  RUT = new THREE.Color("#b4cdf2"),
  GRASS = new THREE.Color("#a5d673"),
  ROAD = new THREE.Color("#8d95a8"),
  WET = new THREE.Color("#8795bd");
/** 한 장에 훑는 줄의 수 — 온 밭을 매 장 다시 그리지 않는다 */
const SWEEP = 9;
const CELLS = COLS * ROWS,
  LAST_COL = COLS - 1,
  LAST_ROW = ROWS - 1;

/** 눈밭 */
export class Ground {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly shown = new Float32Array(CELLS);
  private field: Field | null = null;
  private roadZ = 0;
  private roadHalf = 1;
  private row = 0;
  /** 해가 난 뒤 젖어 드는 정도(0..1)와 줄·칸마다 젖는 몫 */
  private damp = 0;
  private readonly blots = blots();
  private readonly tint = new THREE.Color();

  constructor() {
    const shape = new THREE.BufferGeometry(),
      wide = COLS + 1,
      numbers = wide * (ROWS + 1) * 3,
      at = new Float32Array(numbers),
      up = new Float32Array(numbers),
      paint = new Float32Array(numbers),
      order: number[] = [];
    for (let row = 0; row <= ROWS; row += 1)
      for (let col = 0; col <= COLS; col += 1) {
        const i = row * wide + col;
        at[i * 3] = col * CELL - EDGE.x;
        at[i * 3 + 2] = row * CELL - EDGE.z;
        up[i * 3 + 1] = 1;
        if (row === ROWS || col === COLS) continue;
        const right = i + 1,
          below = i + wide,
          across = below + 1;
        order.push(i, below, right, right, below, across);
      }
    const positions = new THREE.BufferAttribute(at, 3),
      normals = new THREE.BufferAttribute(up, 3),
      colors = new THREE.BufferAttribute(paint, 3);
    for (const each of [positions, normals, colors]) each.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute("position", positions);
    shape.setAttribute("normal", normals);
    shape.setAttribute("color", colors);
    shape.setIndex(order);
    const snow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    this.mesh = new THREE.Mesh(shape, snow);
    this.mesh.receiveShadow = true;
    // 바닥을 가장 먼저 그려야 크기 테가 그 위에 온다
    this.mesh.renderOrder = -4;
    this.mesh.frustumCulled = false;
  }

  /** 새 동네를 깐다 */
  lay(town: Town, field: Field) {
    this.field = field;
    this.roadZ = town.road.z;
    this.roadHalf = town.road.half;
    this.shown.set(field.snow);
    this.damp = 0;
    this.paint(0, ROWS);
    this.touch();
  }

  /** 눈밭이 얼룩얼룩 젖는다. share: 0..1 */
  soak(share: number) {
    this.damp = share;
  }

  /** z 둘레와, 치우는 중이면 찻길을 다시 그린다 */
  update(dt: number, z: number, isPlowing: boolean) {
    const share = ease(16, dt);
    this.settleAround(z, 8, share);
    if (isPlowing) this.settleAround(this.roadZ, 7, share);
    const next = this.row + SWEEP;
    this.settle(this.row, next, 1);
    this.row = next >= ROWS ? 0 : next;
    this.touch();
  }

  /* ─── 내부 ─────────────────────────── */

  private settleAround(z: number, rows: number, share: number) {
    const along = (z + EDGE.z) / CELL,
      here = Math.round(along),
      from = here - rows,
      to = here + rows;
    this.settle(from, to, share);
  }

  // 그 줄들의 눈을 지금 값으로 다가가게 하고 다시 그린다
  private settle(from: number, to: number, share: number) {
    const { field, shown } = this;
    if (!field) return;
    const first = Math.max(0, from),
      last = Math.min(ROWS, to);
    for (let i = first * COLS; i < last * COLS; i += 1)
      shown[i] += (field.snow[i] - shown[i]) * share;
    this.paint(first, last);
  }

  private paint(from: number, to: number) {
    const { geometry } = this.mesh,
      at = geometry.attributes.position.array,
      up = geometry.attributes.normal.array,
      paint = geometry.attributes.color.array,
      wide = COLS + 1;
    for (let row = from; row <= to; row += 1)
      for (let col = 0; col <= COLS; col += 1) {
        const i = (row * wide + col) * 3,
          left = col - 1,
          above = row - 1,
          a = this.deep(left, above),
          b = this.deep(col, above),
          c = this.deep(left, row),
          d = this.deep(col, row),
          deep = (a + b + c + d) / 4,
          slopeX = ((b + d - a - c) / 2) * (DEEP / CELL),
          slopeZ = ((c + d - a - b) / 2) * (DEEP / CELL),
          long = Math.hypot(slopeX, slopeZ, 1);
        at[i + 1] = (deep - 1) * DEEP;
        up[i] = -slopeX / long;
        up[i + 1] = 1 / long;
        up[i + 2] = -slopeZ / long;
        const z = row * CELL - EDGE.z,
          across = z - this.roadZ,
          isRoad = Math.abs(across) <= this.roadHalf;
        this.shade(deep, isRoad);
        const soaked = this.damp * this.blots[row * wide + col];
        this.tint.lerp(WET, soaked);
        paint[i] = this.tint.r;
        paint[i + 1] = this.tint.g;
        paint[i + 2] = this.tint.b;
      }
  }

  private shade(deep: number, isRoad: boolean) {
    const { tint } = this;
    if (isRoad) {
      const thick = deep * 1.25,
        cover = Math.min(1, thick);
      tint.copy(ROAD).lerp(FRESH, cover);
      return;
    }
    if (deep < 0.16) {
      const cover = deep / 0.16;
      tint.copy(GRASS).lerp(RUT, cover);
      return;
    }
    const piled = (deep - 0.16) / 0.84;
    tint.copy(RUT).lerp(FRESH, piled);
  }

  private deep(col: number, row: number): number {
    const inCol = clamp(col, 0, LAST_COL),
      inRow = clamp(row, 0, LAST_ROW);
    return this.shown[inRow * COLS + inCol];
  }

  private touch() {
    const { position, normal, color } = this.mesh.geometry.attributes;
    for (const each of [position, normal, color]) each.needsUpdate = true;
  }
}

/* ─── 내부 ─────────────────────────── */

// 꼭짓점마다 젖는 몫: 군데군데 크고 작은 얼룩
function blots(): Float32Array {
  const wide = COLS + 1,
    count = wide * (ROWS + 1),
    out = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const col = i % wide,
      x = col * CELL,
      z = ((i - col) / wide) * CELL,
      waveA = x * 1.9 + z * 0.7,
      waveB = z * 2.3 - x * 0.9,
      waveC = x * 3.7 + z * 3.1,
      wave = Math.sin(waveA) * Math.sin(waveB) + Math.sin(waveC) * 0.25,
      deep = (wave - 0.42) * 2.4;
    out[i] = clamp(deep, 0, 0.55);
  }
  return out;
}

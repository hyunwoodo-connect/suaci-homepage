import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp } from "@/lib/game-kit/maths";

import type { Field } from "./field";
import { CELL, COLS, ROWS } from "./field";
import type { Town } from "./town";
import { EDGE } from "./town";

// 눈밭의 그림: 지나간 길이 정말로 파인다. 흰 눈은 붙는 눈, 푸르스름한 데는 다져진 길, 풀과 젖은 길은 눈이 녹는 데다

/** 눈이 다 있을 때와 하나도 없을 때의 높이 차이(m) */
const DEEP = 0.15;
const FRESH = new THREE.Color("#fbfcff"),
  RUT = new THREE.Color("#b4cdf2"),
  GRASS = new THREE.Color("#a5d673"),
  ROAD = new THREE.Color("#5f6b84");
/** 한 장에 훑는 줄의 수 — 온 밭을 매 장 다시 그리지 않는다 */
const SWEEP = 12;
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
    this.paint(0, ROWS);
    this.touch();
  }

  /** z 둘레를 바로 다시 그리고, 나머지는 몇 줄씩 돌아가며 그린다 */
  update(dt: number, z: number) {
    const share = ease(16, dt);
    this.settleAround(z, 8, share);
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
        paint[i] = this.tint.r;
        paint[i + 1] = this.tint.g;
        paint[i + 2] = this.tint.b;
      }
  }

  private shade(deep: number, isRoad: boolean) {
    const { tint } = this;
    if (isRoad) {
      tint.copy(ROAD);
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

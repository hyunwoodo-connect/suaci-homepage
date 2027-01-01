import { clamp } from "@/lib/game-kit/maths";

import { distance } from "./math";
import type { Patch, Spot, Town } from "./town";
import { APRON, EDGE } from "./town";

// 눈밭: 한 칸 한 칸 눈이 얼마나 남았나(0..1). 굴러간 자리는 눈이 걷혀 길이 되고, 한 번 쓴 눈은 다시 쌓이지 않는다

/** 한 칸의 길이(m) */
export const CELL = 0.25;
/** 칸의 수(가로·세로) */
export const COLS = (EDGE.x * 2) / CELL,
  ROWS = (EDGE.z * 2) / CELL;
const CELLS = COLS * ROWS;
/** 이보다 얇은 눈은 붙지 않는다 */
export const THIN = 0.34;
/** 다져진 자리의 가장자리가 번지는 폭(m) */
const EDGING = 0.5;
/** 굴러간 자리에 남는 다져진 눈 */
const PACKED = 0.16;

/** 눈밭 */
export class Field {
  readonly snow = new Float32Array(CELLS);

  constructor(town: Town) {
    for (let row = 0; row < ROWS; row += 1)
      for (let col = 0; col < COLS; col += 1) {
        const x = (col + 0.5) * CELL - EDGE.x,
          z = (row + 0.5) * CELL - EDGE.z,
          across = z - town.road.z,
          isRoad = Math.abs(across) < town.road.half;
        let deep = isRoad ? 0 : 1;
        for (const patch of town.patches) {
          const melted = thawed(patch, x, z);
          deep = Math.min(deep, melted);
        }
        this.snow[row * COLS + col] = deep;
      }
    for (const site of town.sites) this.tread(site);
  }

  /** 그 자리의 눈 */
  at(x: number, z: number): number {
    const col = columnOf(x),
      row = rowOf(z);
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return 0;
    return this.snow[row * COLS + col];
  }

  /** 반지름 reach 만큼 눈을 떠 간다. 붙은 눈의 넓이(m², 두께를 곱한 값)를 돌려준다 */
  scoop(x: number, z: number, reach: number): number {
    let taken = 0;
    this.each(x, z, reach, (at) => {
      const deep = this.snow[at];
      if (deep <= THIN) return;
      taken += (deep - PACKED) * CELL * CELL;
      this.snow[at] = PACKED;
    });
    return taken;
  }

  /** 그 둘레의 눈을 걷어 낸다(쓸거나 파헤친 자리). 걷힌 칸이 있으면 true */
  clear(x: number, z: number, reach: number): boolean {
    let isCleared = false;
    this.each(x, z, reach, (at) => {
      if (this.snow[at] <= PACKED) return;
      this.snow[at] = PACKED;
      isCleared = true;
    });
    return isCleared;
  }

  /** 그 둘레에 새 눈이 덮인다(끝에 누울 자리) */
  cover(spot: Spot, reach: number, dt: number) {
    const more = dt * 1.4;
    this.each(spot.x, spot.z, reach, (at) => {
      const piled = this.snow[at] + more;
      this.snow[at] = Math.min(1, piled);
    });
  }

  /* ─── 내부 ─────────────────────────── */

  // 눈사람 자리 둘레는 밟아 다져져 있다. 가장자리는 눈이 조금씩 남아 둥글게 보인다
  private tread(site: Spot) {
    this.each(site.x, site.z, APRON + EDGING, (at) => {
      const x = ((at % COLS) + 0.5) * CELL - EDGE.x,
        rows = at / COLS,
        row = Math.floor(rows),
        z = (row + 0.5) * CELL - EDGE.z,
        out = distance(site, { x, z }) - APRON,
        rim = out / EDGING + 1,
        left = PACKED + (THIN - PACKED) * clamp(rim, 0, 1);
      this.snow[at] = Math.min(this.snow[at], left);
    });
  }

  private each(x: number, z: number, reach: number, run: (at: number) => void) {
    const left = x - reach,
      right = x + reach,
      back = z - reach,
      front = z + reach,
      firstCol = columnOf(left),
      lastCol = columnOf(right),
      firstRow = rowOf(back),
      lastRow = rowOf(front);
    for (let row = firstRow; row <= lastRow; row += 1)
      for (let col = firstCol; col <= lastCol; col += 1) {
        if (row < 0 || col < 0 || row >= ROWS || col >= COLS) continue;
        const dx = (col + 0.5) * CELL - EDGE.x - x,
          dz = (row + 0.5) * CELL - EDGE.z - z;
        const at = row * COLS + col;
        if (dx * dx + dz * dz <= reach * reach) run(at);
      }
  }
}

/* ─── 내부 ─────────────────────────── */

// 볕 든 땅: 가운데는 다 녹았고 가장자리로 갈수록 남았다
function thawed(patch: Patch, x: number, z: number): number {
  const far = distance(patch, { x, z }) - patch.r,
    share = far / 0.4 + 0.5;
  return clamp(share, 0, 1);
}

function columnOf(x: number): number {
  const along = (x + EDGE.x) / CELL;
  return Math.floor(along);
}

function rowOf(z: number): number {
  const along = (z + EDGE.z) / CELL;
  return Math.floor(along);
}

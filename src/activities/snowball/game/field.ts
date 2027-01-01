import { clamp } from "@/lib/game-kit/maths";

import { distance } from "./math";
import type { Spot, Sunny, Town } from "./town";
import { EDGE } from "./town";

// 눈밭: 한 칸 한 칸 눈이 얼마나 남았나(0..1). 지나간 길은 파이고, 파인 데서는 더 붙지 않는다

/** 한 칸의 길이(m) */
export const CELL = 0.25;
/** 칸의 수(가로·세로) */
export const COLS = (EDGE.x * 2) / CELL,
  ROWS = (EDGE.z * 2) / CELL;
const CELLS = COLS * ROWS;
/** 이보다 얇은 눈은 붙지 않는다 · 굴러간 자리에 남는 눈 */
const THIN = 0.34,
  LEFT = 0.16;
/** 볕에 얇아진 눈 */
const DAMP = 0.3;
/** 찻길에 처음 쌓인 눈 */
const ROAD_SNOW = 0.5;

/** 눈밭 */
export class Field {
  readonly snow = new Float32Array(CELLS);
  /** 다 쌓였을 때의 눈(해가 드는 데는 0) */
  readonly most = new Float32Array(CELLS);
  /** 아직 뿌리지 않은 눈 — 온 밭을 매 장 훑지 않게 모았다 뿌린다 */
  private due = 0;

  constructor(private readonly town: Town) {
    for (let row = 0; row < ROWS; row += 1)
      for (let col = 0; col < COLS; col += 1) {
        const x = (col + 0.5) * CELL - EDGE.x,
          z = (row + 0.5) * CELL - EDGE.z,
          across = z - town.road.z,
          isRoad = Math.abs(across) < town.road.half;
        let deep = isRoad ? ROAD_SNOW : 1;
        for (const sunny of town.sunny) {
          const melted = this.shade(sunny, x, z);
          deep = Math.min(deep, melted);
        }
        const at = row * COLS + col;
        this.snow[at] = deep;
        this.most[at] = deep;
      }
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
      taken += (deep - LEFT) * CELL * CELL;
      this.snow[at] = LEFT;
    });
    return taken;
  }

  /** 제설차가 지나간 자리를 치운다 */
  plow(x: number) {
    const { z, half } = this.town.road;
    this.each(x, z, half, (at) => {
      this.snow[at] = 0.08;
    });
  }

  /** 내리는 눈이 천천히 다시 쌓인다. rate: 1초에 쌓이는 몫 */
  fall(dt: number, rate: number) {
    this.due += dt * rate;
    if (this.due < 0.004) return;
    const more = this.due;
    this.due = 0;
    for (let at = 0; at < this.snow.length; at += 1) {
      const piled = this.snow[at] + more;
      this.snow[at] = Math.min(this.most[at], piled);
    }
  }

  /** 볕에 얇아진다: 그 둘레의 눈이 붙지 않을 만큼 내려앉는다 */
  thaw(spot: Spot, reach: number, dt: number) {
    const less = dt * 0.5;
    this.each(spot.x, spot.z, reach, (at) => {
      if (this.snow[at] <= DAMP) return;
      const thinner = this.snow[at] - less;
      this.snow[at] = Math.max(DAMP, thinner);
    });
  }

  /** 그 둘레에 새 눈이 덮인다 */
  cover(spot: Spot, reach: number, dt: number) {
    const more = dt * 1.4;
    this.each(spot.x, spot.z, reach, (at) => {
      const piled = this.snow[at] + more;
      this.snow[at] = Math.min(1, piled);
    });
  }

  /* ─── 내부 ─────────────────────────── */

  // 해가 드는 자리: 가운데는 다 녹았고 가장자리로 갈수록 남았다
  private shade(sunny: Sunny, x: number, z: number): number {
    const far = distance(sunny, { x, z }) - sunny.r,
      share = far / 0.4 + 0.5;
    return clamp(share, 0, 1);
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

function columnOf(x: number): number {
  const along = (x + EDGE.x) / CELL;
  return Math.floor(along);
}

function rowOf(z: number): number {
  const along = (z + EDGE.z) / CELL;
  return Math.floor(along);
}

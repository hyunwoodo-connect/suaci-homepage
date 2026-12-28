import { brushesOf, enoughOf } from "../brush";
import { FACE } from "../face";
import type { Point } from "../faceData";
import type { Ledger, Reading } from "../grade";
import { newLedger, pour, read, wipe } from "../grade";
import type { Product, ProductId, ZoneName } from "../products";
import { productsFor } from "../products";
import { bandOf, spineOf, targetsFor } from "../targets";

// 시험용 손: 진짜 얼굴의 점으로 자리 그림을 흉내 내고(그림 파일 없이), Makeup 이 붓을 찍는 간격대로 장부에 적는다

const CELL = 5;
/** 시험 표(층 1050×1400 을 5px 칸으로) */
export const GRID = { w: 210, h: 280, cell: CELL };
const SIZE = GRID.w * GRID.h;
const SCALE = 1050 / 840;
const ERASER = 18 * SCALE;

/** 제품 목록 */
export const PRODUCTS = productsFor(FACE.skin);
/** 합성 자리 그림으로 지은 밑그림 */
export const TARGETS = targetsFor(FACE, { tables: tables(), above: 24 }, GRID, brushesOf(PRODUCTS));

/** 붓을 든 손 하나 */
export class Hand {
  readonly ledger: Ledger = newLedger(GRID);
  readonly product: Product;
  private last: Point | null = null;
  private travelled = 0;
  private seed = 11;

  constructor(readonly id: ProductId) {
    this.product = PRODUCTS.find((each) => each.id === id) ?? PRODUCTS[0];
  }

  get radius(): number {
    return this.product.radius * SCALE;
  }

  /** 꺾은선을 따라 한 획 긋는다 */
  stroke(points: readonly Point[]): this {
    this.last = null;
    this.travelled = 0;
    for (const [x, y] of points) this.strokeTo(x, y, false);
    return this;
  }

  /** 면봉으로 한 획 지운다 */
  erase(points: readonly Point[]): this {
    this.last = null;
    for (const [x, y] of points) this.strokeTo(x, y, true);
    return this;
  }

  /** 한 자리를 톡 누른다 */
  tap(at: Point): this {
    this.last = null;
    this.travelled = 0;
    const times = this.product.tap ?? 2;
    for (let i = 0; i < times; i += 1) this.strokeTo(at[0], at[1], false);
    return this;
  }

  /** 밑그림을 따라 한 번 곱게 채운다(jitter 만큼 손이 떨린다) */
  follow(jitter = 0): this {
    const band = bandOf(this.radius);
    for (const path of spineOf(TARGETS[this.id], GRID, band)) {
      const dx = this.noise(jitter),
        dy = this.noise(jitter);
      const shaky = path.map(([x, y]): Point => [
        x + dx + this.noise(jitter / 2),
        y + dy + this.noise(jitter / 2),
      ]);
      this.stroke(shaky);
    }
    return this;
  }

  reading(): Reading {
    return read(this.ledger, TARGETS[this.id], this.product.need, enoughOf(this.product));
  }

  private noise(size: number): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return (this.seed / 4294967296 - 0.5) * 2 * size;
  }

  private strokeTo(x: number, y: number, isErasing: boolean) {
    const product = this.product,
      from = this.last ?? [x, y],
      radius = isErasing ? ERASER : this.radius,
      step = Math.max(0.8, radius * 0.3),
      length = Math.hypot(x - from[0], y - from[1]),
      count = Math.max(1, Math.round(length / step));
    for (let i = 1; i <= count; i += 1) {
      const share = i / count,
        hx = from[0] + (x - from[0]) * share,
        hy = from[1] + (y - from[1]) * share;
      this.travelled += length / count;
      if (isErasing) {
        wipe(this.ledger, GRID, { x: hx, y: hy, radius });
        continue;
      }
      const spread = product.scatter ? radius * product.scatter : 0,
        px = hx + this.noise(spread / 2),
        py = hy + this.noise(spread / 2);
      const worn = product.fade ? 1 - this.travelled / (radius * product.fade) : 1,
        amount = product.grains ? 1 : product.flow * Math.max(0.05, worn);
      pour(this.ledger, GRID, { x: px, y: py, radius, amount, isToned: true });
    }
    this.last = [x, y];
  }
}

/** 디렉터의 꼼수: 그 제품 높이에 얼굴을 가로지르는 줄의 양 끝 */
export const LINE: Record<ProductId, [Point, Point]> = {
  base: [[180, 700], [870, 700]],
  conceal: [[250, 688], [800, 688]],
  brow: [[190, 485], [860, 485]],
  eye: [[250, 570], [800, 570]],
  glitter: [[250, 570], [800, 570]],
  liner: [[255, 585], [795, 585]],
  lash: [[250, 578], [800, 578]],
  cheek: [[160, 810], [900, 810]],
  contour: [[180, 880], [880, 880]],
  high: [[505, 730], [550, 730]],
  tint: [[400, 1025], [660, 1025]],
  stick: [[400, 1025], [660, 1025]],
  gloss: [[400, 1025], [660, 1025]],
}; // prettier-ignore

/** 가로줄을 왔다 갔다 */
export function line(id: ProductId, dy = 0): Point[] {
  const [a, b] = LINE[id];
  const from: Point = [a[0], a[1] + dy],
    to: Point = [b[0], b[1] + dy];
  return [from, to, from, to, from];
}

/** y0~y1 사이를 얼굴 너비로 촘촘히 문지르는 띠 */
export function band(y0: number, y1: number, gap = 24): Point[] {
  const path: Point[] = [];
  for (let y = y0; y <= y1; y += gap) path.push([170, y], [880, y + gap / 2]);
  return path;
}

/** 얼굴 전체를 문지른다 */
export function scrub(): Point[] {
  return band(290, 1340, 100);
}

/** 디렉터의 꼼수: 밑그림을 통째로 덮는 네모(쪽마다 밑그림을 둘러싼 칸을 지그재그로) */
export function square(hand: Hand): Hand {
  const target = TARGETS[hand.id],
    sides = target.isSided ? [0, 1] : [0];
  for (const side of sides) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    target.cells.forEach((value, index) => {
      const column = index % GRID.w,
        row = (index - column) / GRID.w;
      if (value === 0 || (target.isSided && (column < GRID.w / 2 ? 0 : 1) !== side)) return;
      left = Math.min(left, column * CELL);
      right = Math.max(right, (column + 1) * CELL);
      top = Math.min(top, row * CELL);
      bottom = Math.max(bottom, (row + 1) * CELL);
    });
    const gap = Math.max(8, hand.radius * 0.8),
      path: Point[] = [];
    for (let y = top; y <= bottom; y += gap) path.push([left, y], [right, y], [left, y]);
    hand.stroke(path);
  }
  return hand;
}

/** 꼼수의 뒷손: 두 눈알만 면봉으로 지운다 */
export function wipeEyeballs(hand: Hand): Hand {
  for (const [x, y, radius] of FACE.iris) {
    for (const dy of [-12, 0, 12]) hand.erase([[x - radius, y + dy], [x + radius, y + dy]]); // prettier-ignore
  }
  return hand;
}

/* ─── 내부 ─────────────────────────── */

// 얼굴의 점으로 그린 자리 그림(알파 표)
function tables(): Record<ZoneName, Uint8Array> {
  const all = new Uint8Array(SIZE).fill(255);
  const paint = (isIn: (x: number, y: number) => boolean) => {
    const table = new Uint8Array(SIZE);
    for (let index = 0; index < SIZE; index += 1) {
      const column = index % GRID.w,
        row = (index - column) / GRID.w;
      if (isIn((column + 0.5) * CELL, (row + 0.5) * CELL)) table[index] = 255;
    }
    return table;
  };
  const inAny = (shapes: readonly (readonly Point[])[], x: number, y: number) =>
    shapes.some((shape) => isInside(shape, x, y));
  const rings = FACE.eyes.map((eye) => eye.ring);
  // 눈 자리: 눈 둘레의 넉넉한 타원에서 눈알(눈 둘레 점 안)을 뺀 것
  const eye = paint((x, y) => {
    const isAround = FACE.eyes.some(({ center, width }) => {
      const dx = (x - center[0]) / (width * 0.85),
        dy = (y - center[1]) / (width * 0.42);
      return dx * dx + dy * dy <= 1;
    });
    return isAround && !inAny(rings, x, y);
  });
  // 속눈썹 자리: 눈 둘레 윗줄의 바로 위 띠
  const lash = paint((x, y) => !inAny(rings, x, y) && inAny(rings, x, y + 40) && y < 615);
  // 피부: 얼굴 둘레를 닮은 타원
  const skin = paint((x, y) => {
    const dx = (x - 525) / 365,
      dy = (y - 760) / 520;
    return dx * dx + dy * dy <= 1;
  });
  return {
    skin,
    glow: all,
    any: all,
    lip: paint((x, y) => isInside(FACE.lip, x, y)),
    brow: paint((x, y) => inAny(FACE.brows, x, y)),
    eye,
    lineZone: eye,
    lash,
  };
}

// 점이 다각형 안인가
function isInside(shape: readonly Point[], x: number, y: number): boolean {
  let isIn = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i, i += 1) {
    const [ax, ay] = shape[i],
      [bx, by] = shape[j],
      crosses = ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax;
    if (crosses) isIn = !isIn;
  }
  return isIn;
}

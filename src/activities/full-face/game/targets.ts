import type { FaceData, Point } from "./faceData";
import type { Grid, Target } from "./grade";
import type { ProductId, ZoneName } from "./products";

// 제품마다 올라가야 하는 자리. 입술·눈썹처럼 자리 그림이 있는 것은 그 그림을,
// 블러셔·쉐딩처럼 피부 어디에나 칠해지는 것은 얼굴의 점에서 잡은 타원을 제자리로 본다

/** 자리 그림의 성긴 표(칸마다 알파)와, 그 알파보다 진해야 자리 안이라는 문턱 */
export interface ZoneTables {
  tables: Readonly<Record<ZoneName, Uint8Array>>;
  above: number;
}

/** 타원 하나: 가운데, 가로·세로 반지름(층 px) */
interface Oval {
  at: Point;
  rx: number;
  ry: number;
}

/** 제자리 둘레를 몇 칸까지 봐주나 */
const NEAR_TIGHT = 3,
  NEAR_LOOSE = 6;

/** 눈두덩의 높이: 눈 가운데에서 눈 너비의 이만큼 위까지 */
const LID_HEIGHT = 0.42;

/** 얼굴 하나의 제품별 제자리 */
export function targetsFor(
  face: FaceData,
  zones: ZoneTables,
  grid: Grid,
): Record<ProductId, Target> {
  const width = face.eyes[0].width,
    points = face.points;
  const inZone = (zone: ZoneName) => maskOf(zones.tables[zone], zones.above);
  const skin = inZone("skin"),
    lip = inZone("lip"),
    eye = inZone("eye");
  const pair = (spots: readonly [Point, Point], rx: number, ry: number): Oval[] =>
    spots.map((at) => ({ at, rx: width * rx, ry: width * ry }));
  // 쉐딩은 광대 아래에서 턱선으로 내려오는 그늘
  const hollow = (side: 0 | 1): Point => {
    const bone = points.bone[side],
      jaw = points.jaw[side],
      inward = side === 0 ? width * 0.18 : -width * 0.18;
    return [(bone[0] + jaw[0]) / 2 + inward, (bone[1] + jaw[1]) / 2];
  };
  const bridge: Point = [
      (points.nose0[0] + points.nose1[0]) / 2,
      (points.nose0[1] + points.nose1[1]) / 2,
    ],
    bridgeHalf = (points.nose1[1] - points.nose0[1]) / 2;
  const lineZone = inZone("lineZone"),
    browZone = inZone("brow"),
    lashZone = inZone("lash"),
    lids = upperHalf(eye, face, grid),
    line = withoutIris(lineZone, face, grid);
  const sided = (cells: Uint8Array, reach: number): Target => {
    const near = spread(cells, grid, reach);
    return { cells, near, isSided: true };
  };
  const on = (ovals: readonly Oval[]) => both(ovalsMask(ovals, grid), skin);
  const bridgeOval: Oval = { at: bridge, rx: width * 0.2, ry: bridgeHalf * 1.1 },
    high = on([bridgeOval]),
    highNear = spread(high, grid, NEAR_TIGHT);
  const hollows = [hollow(0), hollow(1)].map((at): Oval => ({ at, rx: width * 0.4, ry: width })),
    underOvals = pair(points.under, 0.6, 0.3),
    cheekOvals = pair(points.cheek, 0.75, 0.55),
    conceal = on(underOvals),
    cheek = on(cheekOvals),
    contour = on(hollows);
  return {
    base: sided(skin, NEAR_TIGHT),
    conceal: sided(conceal, NEAR_TIGHT),
    cheek: sided(cheek, NEAR_LOOSE),
    contour: sided(contour, NEAR_LOOSE),
    high: { cells: high, near: highNear, isSided: false },
    brow: sided(browZone, NEAR_LOOSE),
    eye: sided(lids, NEAR_LOOSE),
    glitter: sided(lids, NEAR_LOOSE),
    liner: sided(line, NEAR_TIGHT),
    lash: sided(lashZone, NEAR_LOOSE),
    tint: sided(lip, NEAR_LOOSE),
    stick: sided(lip, NEAR_LOOSE),
    gloss: sided(lip, NEAR_LOOSE),
  };
}

/* ─── 내부 ─────────────────────────── */

function maskOf(table: Uint8Array, above: number): Uint8Array {
  return table.map((alpha) => (alpha > above ? 1 : 0));
}

function both(a: Uint8Array, b: Uint8Array): Uint8Array {
  return a.map((value, index) => (value > 0 && b[index] > 0 ? 1 : 0));
}

function ovalsMask(ovals: readonly Oval[], grid: Grid): Uint8Array {
  const size = grid.w * grid.h,
    mask = new Uint8Array(size);
  for (let index = 0; index < mask.length; index += 1) {
    const [x, y] = centreOf(index, grid);
    const isIn = ovals.some((oval) => {
      const dx = (x - oval.at[0]) / oval.rx,
        dy = (y - oval.at[1]) / oval.ry;
      return dx * dx + dy * dy <= 1;
    });
    if (isIn) mask[index] = 1;
  }
  return mask;
}

// 칸의 가운데(층 px)
function centreOf(index: number, grid: Grid): Point {
  const column = index % grid.w,
    row = (index - column) / grid.w;
  return [(column + 0.5) * grid.cell, (row + 0.5) * grid.cell];
}

// 눈 가운데보다 위쪽에서 눈썹뼈 아래까지(사람이 실제로 섀도를 올리는 눈두덩)만 남긴다. 눈 밑은 섀도·글리터의 제자리가 아니다
function upperHalf(eye: Uint8Array, face: FaceData, grid: Grid): Uint8Array {
  const middle = grid.w / 2;
  return eye.map((value, index) => {
    const side = index % grid.w < middle ? 0 : 1,
      y = centreOf(index, grid)[1];
    const eye = face.eyes[side],
      top = eye.center[1] - eye.width * LID_HEIGHT;
    return value > 0 && y < eye.center[1] && y > top ? 1 : 0;
  });
}

// 눈동자 위는 아이라인의 제자리가 아니다
function withoutIris(line: Uint8Array, face: FaceData, grid: Grid): Uint8Array {
  return line.map((value, index) => {
    const [x, y] = centreOf(index, grid);
    const isOnIris = face.iris.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < radius);
    return value > 0 && !isOnIris ? 1 : 0;
  });
}

// 제자리를 둘레로 reach 칸 넓힌다
function spread(cells: Uint8Array, grid: Grid, reach: number): Uint8Array {
  const out = new Uint8Array(cells.length);
  for (let index = 0; index < cells.length; index += 1) {
    if (cells[index] === 0) continue;
    const column = index % grid.w,
      row = (index - column) / grid.w,
      up = row - reach,
      down = row + reach,
      back = column - reach,
      forth = column + reach,
      lastRow = grid.h - 1,
      lastColumn = grid.w - 1;
    const fromRow = Math.max(0, up),
      toRow = Math.min(lastRow, down),
      fromColumn = Math.max(0, back),
      toColumn = Math.min(lastColumn, forth);
    for (let r = fromRow; r <= toRow; r += 1) {
      for (let c = fromColumn; c <= toColumn; c += 1) out[r * grid.w + c] = 1;
    }
  }
  return out;
}

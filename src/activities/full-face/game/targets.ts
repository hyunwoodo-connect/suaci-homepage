import type { FaceData, Point } from "./faceData";
import type { Grid, Need, Part, Target } from "./grade";
import { FULL_COST } from "./grade";
import type { ProductId, ZoneName } from "./products";

// 제품마다의 밑그림(올라가야 하는 자리). 입술처럼 자리 그림이 있는 것은 그 그림을,
// 블러셔·쉐딩처럼 피부 어디에나 칠해지는 것은 얼굴의 점에서 잡은 타원을 밑그림으로 본다.
// 밑그림은 붓 한두 번으로 채워지는 굵기여야 한다 — 눈썹·아이라인은 자리 그림의 한가운데 띠만 밑그림이다

/** 자리 그림의 성긴 표(칸마다 알파)와, 그 알파보다 진해야 자리 안이라는 문턱 */
export interface ZoneTables {
  tables: Readonly<Record<ZoneName, Uint8Array>>;
  above: number;
}

/** 밑그림을 짓는 데 쓰는 붓: 반지름(층 px)과 그 제품의 문턱 */
export interface Brush {
  radius: number;
  need: Need;
}

/** 밑그림 둘레를 세는 법: 어디에 묻어도 봐주나, 더 봐주는 자리(also), 묻으면 안 되는 자리(never) */
export interface Shape {
  isAnywhere?: boolean;
  also?: Uint8Array;
  never?: Uint8Array;
}

/** 타원 하나: 가운데, 가로·세로 반지름(층 px) */
interface Oval {
  at: Point;
  rx: number;
  ry: number;
}

/** 밑그림 둘레를 봐주는 너비: 붓 반지름의 이 몫, 이 사이(층 px)에서 */
const FRINGE_SHARE = 0.35,
  FRINGE_MIN = 14;
/** 둘레를 벗어나 이만큼(붓 반지름의 몫, 적어도 RAMP_MIN px) 더 가면 온전히 밖이다 — 가까이 삐져나온 것은 덜 센다 */
const RAMP_SHARE = 0.5,
  RAMP_MIN = 24;
/** 점수가 보는 둘레는 훨씬 좁다: 붓 반지름의 이 몫(적어도 이만큼 px)까지만 봐주고, 그만큼 더 가면 온전히 벗어난 것이다 */
const TIGHT_SHARE = 0.08,
  TIGHT_MIN = 6,
  STEEP_SHARE = 0.2,
  STEEP_MIN = 10;
/** 붓 한 번이 덮는 띠의 너비: 붓 반지름의 이 배 */
const BAND = 1.4;
/** 밑그림의 굵기가 붓 띠의 이 배를 넘으면 짧은 쪽으로도 둘로 나눈다(가로줄 한 번으로 못 채우게) */
const TWO_ROWS_FROM = 1.6;
/** 긴 쪽이 이만큼(층 px) 넘으면 네 토막, 아니면 세 토막 */
const FOUR_FROM = 190;
/** 세로가 가로의 이 배를 넘으면 세로로 긴 자리다 */
const TALL_FROM = 1.3;
/** 가는 펜이 장부에서 갖는 가장 작은 반지름(grade 의 MIN_REACH 와 같다) */
const PEN_REACH = 10;

/** 한 번에 채우는 길은 밑그림의 양 끝에서 붓 띠의 이만큼 안쪽에서 시작한다(끝이 삐져나가지 않게) */
const INSET = 0.12;
/** 밑그림이 붓 띠보다 이만큼(띠의 몫) 넘게 굵어야 한 줄을 더 긋는다 */
const LANE_SLACK = 0.25;
/** 표에서 대각선 한 칸의 길이 */
const DIAGONAL = 1.4;
/** 거리를 잴 때 먼저 훑는 이웃들(왼쪽·위·위 대각선 둘) */
const BEFORE = [
  [-1, 0],
  [0, -1],
  [-1, -1],
  [1, -1],
] as const;
/** 눈두덩: 눈 가운데에서 눈 너비의 이만큼 위까지, 옆으로 이만큼까지 둥글게 */
const LID_HEIGHT = 0.42,
  LID_HALF = 0.62;
/** 눈썹 밑그림의 굵기(층 px): 눈썹 그림의 한가운데 띠 */
const BROW_CORE = 20;
/** 아이라인 밑그림: 윗속눈썹 선에서 이만큼(층 px) 안 */
const LINE_HALF = 8;

/** 얼굴 하나의 제품별 밑그림 */
export function targetsFor(
  face: FaceData,
  zones: ZoneTables,
  grid: Grid,
  brushes: Readonly<Record<ProductId, Brush>>,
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
  const browZone = inZone("brow"),
    lashZone = inZone("lash"),
    lids = lidsOf(eye, face, grid),
    line = lashLine(face, grid),
    browCore = middleBand(browZone, grid, BROW_CORE);
  const on = (ovals: readonly Oval[]) => both(ovalsMask(ovals, grid), skin);
  const bridgeOval: Oval = { at: bridge, rx: width * 0.2, ry: bridgeHalf * 1.1 },
    hollows = [hollow(0), hollow(1)].map((at): Oval => ({ at, rx: width * 0.4, ry: width })),
    underOvals = pair(points.under, 0.6, 0.3),
    cheekOvals = pair(points.cheek, 0.75, 0.55);
  const eyeball = eyeballOf(eye, face, grid);
  const make = (id: ProductId, cells: Uint8Array, isSided: boolean, shape: Shape = {}): Target =>
    targetOf(cells, grid, brushes[id], { isSided, ...shape });
  const under = on(underOvals),
    cheeks = on(cheekOvals),
    shade = on(hollows),
    ridge = on([bridgeOval]);
  const onEye: Shape = { never: eyeball },
    noCushion = either(eyeball, lip);
  return {
    // 쿠션은 얼굴 어디에 발라도 되지만, 얼굴 밖(머리띠·배경)과 눈알·입술에 묻은 것은 점수가 센다
    base: make("base", skin, true, { isAnywhere: true, never: noCushion }),
    conceal: make("conceal", under, true),
    cheek: make("cheek", cheeks, true),
    contour: make("contour", shade, true),
    high: make("high", ridge, false),
    // 눈썹 그림 안이면 밑그림 밖이어도 눈썹이다
    brow: make("brow", browCore, true, { also: browZone }),
    eye: make("eye", lids, true, onEye),
    glitter: make("glitter", lids, true, onEye),
    liner: make("liner", line, true, onEye),
    lash: make("lash", lashZone, true, onEye),
    tint: make("tint", lip, true),
    stick: make("stick", lip, true),
    gloss: make("gloss", lip, true),
  };
}

/** 밑그림 하나를 짓는다: 붓 굵기에 맞춰 둘레를 봐주고 조각으로 나눈다 */
export function targetOf(
  cells: Uint8Array,
  grid: Grid,
  brush: Brush,
  how: Shape & { isSided: boolean },
): Target {
  const reach = Math.max(PEN_REACH, brush.radius),
    wanted = reach * FRINGE_SHARE,
    fringe = Math.max(FRINGE_MIN, wanted),
    slope = reach * RAMP_SHARE,
    ramp = Math.max(RAMP_MIN, slope),
    nowhere = new Uint8Array(cells.length),
    cost = how.isAnywhere ? nowhere : costOf(cells, grid, { fringe, ramp, ...how });
  const tightWanted = reach * TIGHT_SHARE,
    tight = Math.max(TIGHT_MIN, tightWanted),
    steepWanted = reach * STEEP_SHARE,
    steep = Math.max(STEEP_MIN, steepWanted),
    stray = how.isAnywhere
      ? costOf(cells, grid, { fringe, ramp, never: how.never })
      : costOf(cells, grid, { fringe: tight, ramp: steep, also: how.also, never: how.never });
  const band = reach * BAND,
    { isSided } = how,
    { part, parts } = partition(cells, grid, {
      isSided,
      band,
      rows: brush.need.rows,
      columns: brush.need.columns,
    });
  return { cells, cost, stray, part, parts, isSided, width: grid.w };
}

/** 붓 한 번이 덮는 띠의 너비(층 px) */
export function bandOf(radius: number): number {
  return Math.max(PEN_REACH, radius) * BAND;
}

/** 밑그림을 조각으로 나눈다: 좌우 각각 긴 쪽으로 서너 토막, 붓보다 굵은 자리는 짧은 쪽으로도 둘 */
export function partition(
  cells: Uint8Array,
  grid: Grid,
  how: { isSided: boolean; band: number; rows?: 1 | 2; columns?: number },
): { part: Uint8Array; parts: Part[] } {
  const part = new Uint8Array(cells.length),
    parts: Part[] = [],
    middle = grid.w / 2;
  const sides: (0 | 1)[] = how.isSided ? [0, 1] : [0];
  for (const side of sides) {
    const mine: number[] = [];
    for (let index = 0; index < cells.length; index += 1) {
      if (cells[index] === 0) continue;
      const isMine = !how.isSided || (index % grid.w < middle ? 0 : 1) === side;
      if (isMine) mine.push(index);
    }
    if (mine.length > 0) cut(mine, side, grid, how, part, parts);
  }
  return { part, parts };
}

/** 밑그림을 한 번 곱게 채우는 길(층 px): 쪽마다 한 획. 긴 쪽을 따라가고, 붓보다 굵으면 줄을 바꿔 가며 되돌아온다 */
export function spineOf(target: Target, grid: Grid, band: number): Point[][] {
  const middle = grid.w / 2,
    sides: (0 | 1)[] = target.isSided ? [0, 1] : [0];
  return sides.map((side) => {
    const isTall = target.parts.find((part) => part.side === side)?.isTall === true;
    // 긴 쪽의 줄마다 짧은 쪽으로 어디서 어디까지인가
    const spans = new Map<number, [number, number]>();
    let count = 0;
    for (let index = 0; index < target.cells.length; index += 1) {
      if (target.cells[index] === 0) continue;
      const column = index % grid.w,
        row = (index - column) / grid.w;
      if (target.isSided && (column < middle ? 0 : 1) !== side) continue;
      const along = isTall ? row : column,
        across = isTall ? column : row,
        span = spans.get(along) ?? [across, across];
      const from = Math.min(span[0], across),
        to = Math.max(span[1], across);
      spans.set(along, [from, to]);
      count += 1;
    }
    const order = [...spans.keys()].sort((a, b) => a - b);
    if (order.length === 0) return [];
    const thickness = (count / order.length) * grid.cell,
      thick = thickness / band - LANE_SLACK,
      layers = Math.ceil(thick),
      lanes = Math.max(1, layers),
      quarter = order.length / 4,
      margin = (band * INSET) / grid.cell,
      inset = Math.min(quarter, margin),
      skip = Math.floor(inset),
      halfCells = band / 2 / grid.cell,
      halfBand = Math.round(halfCells),
      stride = Math.max(1, halfBand),
      end = order.length - skip,
      inner = order.slice(skip, end),
      picked = inner.filter((_at, nth) => nth % stride === 0 || nth === inner.length - 1);
    const path: Point[] = [];
    for (let lane = 0; lane < lanes; lane += 1) {
      const share = (lane + 0.5) / lanes,
        run = lane % 2 === 0 ? picked : [...picked].reverse();
      for (const along of run) {
        const [from, to] = spans.get(along) ?? [0, 0],
          across = from + (to - from + 1) * share,
          longAt = (along + 0.5) * grid.cell,
          shortAt = across * grid.cell;
        const point: Point = isTall ? [shortAt, longAt] : [longAt, shortAt];
        path.push(point);
      }
    }
    return path;
  });
}

/* ─── 내부 ─────────────────────────── */

function maskOf(table: Uint8Array, above: number): Uint8Array {
  return table.map((alpha) => (alpha > above ? 1 : 0));
}

function both(a: Uint8Array, b: Uint8Array): Uint8Array {
  return a.map((value, index) => (value > 0 && b[index] > 0 ? 1 : 0));
}

function either(a: Uint8Array, b: Uint8Array): Uint8Array {
  return a.map((value, index) => (value > 0 || b[index] > 0 ? 1 : 0));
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

// 한쪽의 칸들을 조각으로 자른다. 긴 쪽으로는 칸 수가 고르게, 짧은 쪽으로는 줄마다 반씩
function cut(
  mine: readonly number[],
  side: 0 | 1,
  grid: Grid,
  how: { band: number; rows?: 1 | 2; columns?: number },
  part: Uint8Array,
  parts: Part[],
) {
  const columnOf = (index: number) => index % grid.w,
    rowOf = (index: number) => (index - (index % grid.w)) / grid.w;
  const columnsAt = mine.map(columnOf),
    rowsAt = mine.map(rowOf),
    wide = Math.max(...columnsAt) - Math.min(...columnsAt) + 1,
    tall = Math.max(...rowsAt) - Math.min(...rowsAt) + 1,
    isTall = tall > wide * TALL_FROM;
  const along = isTall ? rowOf : columnOf,
    across = isTall ? columnOf : rowOf;
  // 긴 쪽의 줄마다 칸을 모은다
  const lines = new Map<number, number[]>();
  for (const index of mine) {
    const at = along(index),
      line = lines.get(at) ?? [];
    line.push(index);
    lines.set(at, line);
  }
  const order = [...lines.keys()].sort((a, b) => a - b),
    long = Math.max(wide, tall) * grid.cell,
    byLength = long >= FOUR_FROM ? 4 : 3,
    wanted = how.columns ?? byLength,
    columns = Math.min(wanted, order.length),
    thickness = (mine.length / order.length) * grid.cell,
    rows = how.rows ?? (thickness > how.band * TWO_ROWS_FROM ? 2 : 1);
  const first = parts.length;
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < rows; row += 1) {
      parts.push({ side, column, columns, row, rows, isTall, size: 0 });
    }
  }
  let seen = 0;
  order.forEach((at, nth) => {
    const line = lines.get(at) ?? [],
      centre = seen + line.length / 2,
      share = centre / mine.length,
      scaled = share * columns,
      slot = Math.floor(scaled),
      lastColumn = columns - 1,
      column = Math.min(lastColumn, slot);
    seen += line.length;
    line.sort((a, b) => across(a) - across(b));
    // 홀수 줄의 남는 한 칸은 번갈아 준다(한쪽 조각만 커지지 않게)
    const middle = line.length / 2,
      half = nth % 2 === 0 ? Math.ceil(middle) : Math.floor(middle);
    line.forEach((index, place) => {
      const row = rows === 2 && place >= half ? 1 : 0,
        number = first + column * rows + row;
      part[index] = number + 1;
      parts[number].size += 1;
    });
  });
}

// 눈두덩: 눈 가운데보다 위, 눈 위로 둥글게 덮는 반달 안(사람이 실제로 섀도를 올리는 자리). 눈 밑과 눈알은 아니다
function lidsOf(eye: Uint8Array, face: FaceData, grid: Grid): Uint8Array {
  const middle = grid.w / 2;
  return eye.map((value, index) => {
    const side = index % grid.w < middle ? 0 : 1,
      [x, y] = centreOf(index, grid);
    const { center, width } = face.eyes[side],
      dx = (x - center[0]) / (width * LID_HALF),
      dy = (y - center[1]) / (width * LID_HEIGHT),
      isInDome = dx * dx + dy * dy <= 1;
    return value > 0 && y < center[1] && isInDome ? 1 : 0;
  });
}

// 아이라인: 윗속눈썹 선(눈 둘레 점의 위쪽 절반)을 따라가는 가는 띠. 눈물샘 쪽 끝은 긋지 않는다
function lashLine(face: FaceData, grid: Grid): Uint8Array {
  const size = grid.w * grid.h,
    mask = new Uint8Array(size);
  for (const eye of face.eyes) {
    const upper = [...eye.ring.slice(10), eye.ring[0]];
    for (let index = 0; index < size; index += 1) {
      const at = centreOf(index, grid);
      if (distanceTo(upper, at) <= LINE_HALF) mask[index] = 1;
    }
  }
  return mask;
}

// 점에서 꺾은선까지의 거리
function distanceTo(line: readonly Point[], at: Point): number {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1],
      [bx, by] = line[i],
      dx = bx - ax,
      dy = by - ay,
      length = dx * dx + dy * dy,
      along = ((at[0] - ax) * dx + (at[1] - ay) * dy) / Math.max(1, length),
      capped = Math.min(1, along),
      share = Math.max(0, capped),
      offX = at[0] - ax - dx * share,
      offY = at[1] - ay - dy * share,
      far = Math.hypot(offX, offY);
    nearest = Math.min(nearest, far);
  }
  return nearest;
}

// 자리 그림의 세로줄마다 한가운데 thickness(층 px)만 남긴다(휜 띠의 등뼈)
function middleBand(zone: Uint8Array, grid: Grid, thickness: number): Uint8Array {
  const out = new Uint8Array(zone.length),
    cells = thickness / grid.cell,
    keep = Math.round(cells);
  for (let column = 0; column < grid.w; column += 1) {
    const rows: number[] = [];
    for (let row = 0; row < grid.h; row += 1) {
      if (zone[row * grid.w + column] > 0) rows.push(row);
    }
    const spare = (rows.length - keep) / 2,
      lead = Math.floor(spare),
      skip = Math.max(0, lead),
      end = skip + keep;
    for (const row of rows.slice(skip, end)) out[row * grid.w + column] = 1;
  }
  return out;
}

// 눈알: 눈동자 가운데 눈꺼풀에 덮이지 않은 곳(눈 자리 그림이 비워 둔 곳)
function eyeballOf(eye: Uint8Array, face: FaceData, grid: Grid): Uint8Array {
  return eye.map((value, index) => {
    const [x, y] = centreOf(index, grid);
    const isOnIris = face.iris.some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) < radius);
    return value === 0 && isOnIris ? 1 : 0;
  });
}

// 칸마다 밖으로 세는 무게: 밑그림에서 fringe 까지는 0, 거기서 ramp 만큼 더 가면 100
function costOf(
  cells: Uint8Array,
  grid: Grid,
  how: { fringe: number; ramp: number; also?: Uint8Array; never?: Uint8Array },
): Uint8Array {
  const far = distances(cells, grid),
    cost = new Uint8Array(cells.length);
  for (let index = 0; index < cells.length; index += 1) {
    const beyond = (far[index] * grid.cell - how.fringe) / how.ramp,
      capped = Math.min(1, beyond),
      share = Math.max(0, capped),
      isSpared = how.also !== undefined && how.also[index] > 0,
      isBanned = how.never !== undefined && how.never[index] > 0 && cells[index] === 0;
    const scaled = share * FULL_COST,
      weight = Math.round(scaled);
    if (isBanned) cost[index] = FULL_COST;
    else if (!isSpared) cost[index] = weight;
  }
  return cost;
}

// 칸마다 밑그림까지의 거리(칸 수, 대각선은 1.4). 앞으로 한 번, 거꾸로 한 번 훑어서 잰다
function distances(cells: Uint8Array, grid: Grid): Float32Array {
  const far = new Float32Array(cells.length).fill(Infinity),
    { w, h } = grid;
  // 이웃(dx, dy)을 거쳐 오는 길이 더 짧으면 고친다
  const relax = (column: number, row: number, dx: number, dy: number) => {
    const x = column + dx,
      y = row + dy;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const step = dx !== 0 && dy !== 0 ? DIAGONAL : 1,
      index = row * w + column,
      through = far[y * w + x] + step;
    far[index] = Math.min(far[index], through);
  };
  for (let index = 0; index < cells.length; index += 1) {
    if (cells[index] > 0) far[index] = 0;
  }
  for (let row = 0; row < h; row += 1) {
    for (let column = 0; column < w; column += 1) {
      for (const [dx, dy] of BEFORE) relax(column, row, dx, dy);
    }
  }
  for (let row = h - 1; row >= 0; row -= 1) {
    for (let column = w - 1; column >= 0; column -= 1) {
      for (const [dx, dy] of BEFORE) relax(column, row, -dx, -dy);
    }
  }
  return far;
}

import type { Reading, Target } from "./grade";
import type { View } from "./view";

// 밑그림: 고른 제품이 올라갈 자리의 윤곽을 얼굴 위에 점선으로 그린다. 조각마다 따로 보인다 —
// 덜 채운 조각은 또렷한 점선이고 찰수록 옅어지다가, 발랐다고 칠 만큼 차면 사라진다(점선이 물러나야 화장이 보인다).
// 가는 자리(눈썹·아이라인)는 점선 두 줄이 겹쳐 보여서 옅은 띠 하나로 그린다.
// 밑그림 밖에 많이 묻어 지워야 할 때만 그 자리를 다른 색 점으로 짚는다

/** 층 위의 점(px) */
interface Spot {
  x: number;
  y: number;
}

/** 윤곽의 점 하나(층 px)와 그 점이 속한 조각 */
export interface OutlineDot extends Spot {
  part: number;
}

/** 밑그림 한 장을 그리는 데 쓰는 것 */
export interface GuideSpec {
  dots: readonly OutlineDot[];
  /** 조각마다 덮은 몫과 문턱 */
  reading: Pick<Reading, "fills" | "pass" | "top">;
  /** 밖에 묻은 자리들(층 px) */
  spilt: readonly Spot[];
  /** 틀렸다고 깜빡이는 세기(0~1) */
  blink: number;
  /** 가는 자리는 점선 대신 띠로: 쪽마다 가운데를 지나는 길과 띠의 굵기(층 px) */
  wash?: { paths: readonly (readonly OutlineDot[])[]; width: number };
}

const WHITE = "rgba(255,255,255,.96)",
  SHADE = "rgba(11,40,24,.42)",
  WASH = "rgba(255,255,255,.4)",
  WASH_WRONG = "rgba(255,92,60,.45)",
  WASH_EDGE = "rgba(11,40,24,.2)",
  WRONG = "rgba(255,92,60,.95)",
  MESS = "rgba(255,92,60,.9)";
/** 점의 반지름(화면 px)과, 점 사이를 적어도 이만큼(화면 px) 띄운다 */
const DOT = 1.7,
  GAP = 7;
/** 조각이 발랐다고 칠 만큼 찼을 때 점선에 남는 진하기(그 뒤로는 안 그린다) */
const LEFT_AT_PASS = 0.35;
/** 칸의 모서리를 따라 놓은 점은 계단처럼 꺾인다 — 이 거리(칸 수) 안의 이웃과 평균 내어 펴는 횟수 */
const SMOOTH_REACH = 1.6,
  SMOOTH_TIMES = 2;
const FULL_TURN = Math.PI * 2;

/** 밑그림의 가장자리를 따라 점을 놓는다. cell 은 표 한 칸의 크기(층 px).
 * isOuterOnly 면 바깥 둘레만 그린다(쿠션: 얼굴 안의 눈·입 구멍까지 점선을 두르면 어디를 바르라는지 헷갈린다) */
export function outlineOf(target: Target, cell: number, isOuterOnly = false): OutlineDot[] {
  const { part, width } = target,
    height = part.length / width,
    dots: OutlineDot[] = [],
    outside = isOuterOnly ? outsideOf(part, width) : null;
  const isOut = (column: number, row: number) =>
    column < 0 || row < 0 || column >= width || row >= height || part[row * width + column] === 0;
  const sides = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;
  for (let index = 0; index < part.length; index += 1) {
    if (part[index] === 0) continue;
    const column = index % width,
      row = (index - column) / width;
    for (const [dx, dy] of sides) {
      const beside = column + dx,
        below = row + dy;
      if (!isOut(beside, below)) continue;
      const isInFrame = beside >= 0 && below >= 0 && beside < width && below < height;
      if (outside && isInFrame && outside[below * width + beside] === 0) continue;
      const x = (column + 0.5 + dx / 2) * cell,
        y = (row + 0.5 + dy / 2) * cell,
        number = part[index] - 1;
      dots.push({ x, y, part: number });
    }
  }
  let smooth = dots;
  const reach = cell * SMOOTH_REACH;
  for (let i = 0; i < SMOOTH_TIMES; i += 1) smooth = smoothed(smooth, reach);
  return smooth;
}

/** 밑그림을 그린다. ctx 는 화면 px, view 가 보는 자리를 (0, 0, width, height) 에 */
export function drawGuide(
  ctx: CanvasRenderingContext2D,
  view: View,
  width: number,
  ratio: number,
  spec: GuideSpec,
) {
  const scale = width / view.w,
    { fills, pass } = spec.reading,
    radius = DOT * ratio,
    // 멀리서 보면 점이 붙어 선이 된다 — 화면에서 GAP 만큼은 띄우게 솎는다
    gap = (GAP * ratio) / scale,
    spaced = thinned(spec.dots, gap);
  const put = (x: number, y: number, size: number) => {
    const px = (x - view.x) * scale,
      py = (y - view.y) * scale,
      edge = px + size;
    ctx.moveTo(edge, py);
    ctx.arc(px, py, size, 0, FULL_TURN);
  };
  const halo = radius * 1.9,
    bright = radius * (1 + spec.blink * 0.8),
    speck = radius * 1.2;
  ctx.globalCompositeOperation = "source-over";
  // 덜 채운 조각만 그린다: 어두운 테를 두른 흰 점(밝은 피부 위에서도 보인다). 찰수록 옅어진다
  const dotsOf = (part: number) => (spec.wash ? [] : spaced.filter((dot) => dot.part === part));
  fills.forEach((fill, part) => {
    if (fill >= pass) return;
    const share = fill / pass,
      mine = dotsOf(part);
    ctx.globalAlpha = 1 - share * (1 - LEFT_AT_PASS);
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    for (const dot of mine) put(dot.x, dot.y, halo);
    ctx.fill();
    ctx.fillStyle = spec.blink > 0 ? WRONG : WHITE;
    ctx.beginPath();
    for (const dot of mine) put(dot.x, dot.y, bright);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  if (spec.wash) drawWash(ctx, view, scale, { ...spec, wash: spec.wash });
  ctx.fillStyle = MESS;
  ctx.beginPath();
  for (const spot of thinned(spec.spilt, gap)) put(spot.x, spot.y, speck);
  ctx.fill();
}

/* ─── 내부 ─────────────────────────── */

// 가는 자리의 띠: 덜 채운 조각을 지나는 토막만 긋는다
function drawWash(
  ctx: CanvasRenderingContext2D,
  view: View,
  scale: number,
  spec: GuideSpec & { wash: NonNullable<GuideSpec["wash"]> },
) {
  const { fills, pass } = spec.reading,
    { paths, width } = spec.wash;
  const trace = () => {
    ctx.beginPath();
    for (const path of paths) {
      for (let i = 1; i < path.length; i += 1) {
        const from = path[i - 1],
          to = path[i];
        if ((fills[from.part] ?? 0) >= pass) continue;
        const fromX = (from.x - view.x) * scale,
          fromY = (from.y - view.y) * scale,
          toX = (to.x - view.x) * scale,
          toY = (to.y - view.y) * scale;
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
      }
    }
  };
  ctx.lineCap = "round";
  ctx.lineWidth = (width + 4) * scale;
  ctx.strokeStyle = WASH_EDGE;
  trace();
  ctx.stroke();
  ctx.lineWidth = width * scale;
  ctx.strokeStyle = spec.blink > 0 ? WASH_WRONG : WASH;
  trace();
  ctx.stroke();
}

// 밑그림 밖의 칸 가운데 표의 가장자리에서 걸어 들어갈 수 있는 칸(1). 밑그림에 둘러싸인 구멍은 0 으로 남는다
function outsideOf(part: Uint8Array, width: number): Uint8Array {
  const height = part.length / width,
    seen = new Uint8Array(part.length),
    queue: number[] = [];
  const visit = (column: number, row: number) => {
    if (column < 0 || row < 0 || column >= width || row >= height) return;
    const index = row * width + column;
    if (part[index] !== 0 || seen[index] === 1) return;
    seen[index] = 1;
    queue.push(index);
  };
  const lastRow = height - 1,
    lastColumn = width - 1;
  for (let column = 0; column < width; column += 1) {
    visit(column, 0);
    visit(column, lastRow);
  }
  for (let row = 0; row < height; row += 1) {
    visit(0, row);
    visit(lastColumn, row);
  }
  while (queue.length > 0) {
    const index = queue.pop() ?? 0,
      column = index % width,
      row = (index - column) / width,
      left = column - 1,
      right = column + 1,
      above = row - 1,
      below = row + 1;
    visit(left, row);
    visit(right, row);
    visit(column, above);
    visit(column, below);
  }
  return seen;
}

// 점마다 reach 안의 이웃과 평균 낸 자리로 옮긴다(계단이 펴진다)
function smoothed(dots: readonly OutlineDot[], reach: number): OutlineDot[] {
  const near = bucketsOf(dots, reach);
  return dots.map((dot) => {
    let sumX = 0,
      sumY = 0,
      count = 0;
    for (const other of near(dot.x, dot.y)) {
      const dx = other.x - dot.x,
        dy = other.y - dot.y;
      if (Math.hypot(dx, dy) > reach) continue;
      sumX += other.x;
      sumY += other.y;
      count += 1;
    }
    return { ...dot, x: sumX / count, y: sumY / count };
  });
}

/** 솎은 점들을 기억해 둔다(같은 배율로 다시 그릴 때 다시 솎지 않게) */
const THINNED = new WeakMap<readonly Spot[], Map<number, Spot[]>>();

// gap 크기의 칸마다 점을 하나만 남긴다. 점마다 남긴 점 전부와 견주면 밖에 많이 묻은 판(수만 점)에서 획마다 화면이 멈춘다 — 칸으로 한 번에 솎는다
function thinned<T extends Spot>(dots: readonly T[], gap: number): T[] {
  const key = Math.round(gap),
    known = THINNED.get(dots) ?? new Map<number, Spot[]>();
  THINNED.set(dots, known);
  const cached = known.get(key);
  if (cached) return cached as T[];
  const kept: T[] = [],
    reach = Math.max(1, key),
    taken = new Set<number>();
  for (const dot of dots) {
    const across = dot.x / reach,
      down = dot.y / reach,
      column = Math.floor(across),
      row = Math.floor(down),
      cell = row * CELL_STRIDE + column;
    if (taken.has(cell)) continue;
    taken.add(cell);
    kept.push(dot);
  }
  known.set(key, kept);
  return kept;
}

/** 칸 번호를 한 수로 접을 때 한 줄의 폭(화면 좌표의 칸 수보다 넉넉히 크다) */
const CELL_STRIDE = 100_003;

// 점들을 size 칸에 나눠 담고, 한 점 둘레 아홉 칸의 점을 돌려주는 함수를 만든다
function bucketsOf(dots: readonly OutlineDot[], size: number) {
  const cells = new Map<string, OutlineDot[]>();
  const cellOf = (at: number) => Math.floor(at / size);
  const spotOf = (x: number, y: number) => `${cellOf(x)},${cellOf(y)}`;
  for (const dot of dots) {
    const spot = spotOf(dot.x, dot.y),
      here = cells.get(spot) ?? [];
    here.push(dot);
    cells.set(spot, here);
  }
  return (x: number, y: number): OutlineDot[] => {
    const found: OutlineDot[] = [];
    for (const dy of [-size, 0, size]) {
      for (const dx of [-size, 0, size]) {
        const beside = x + dx,
          below = y + dy,
          spot = spotOf(beside, below),
          here = cells.get(spot) ?? [];
        found.push(...here);
      }
    }
    return found;
  };
}

// 채점: 제품마다 밑그림(올라가야 하는 자리의 윤곽)이 있고, 밑그림은 조각으로 나뉜다.
// 붓이 지나간 자리를 성긴 표에 쌓아 두고 '조각마다 얼마나 덮었나'와 '밑그림 밖에 얼마나 묻었나'를 넓이로 센다.
// 덧칠한 횟수는 세지 않는다 — 한 번 곱게 채운 것과 열 번 덧칠한 것은 덮은 넓이가 같으면 같은 점수다

/** 성긴 표의 크기: 가로·세로 칸 수와 한 칸의 한 변(층 px) */
export interface Grid {
  w: number;
  h: number;
  cell: number;
}

/** 제품 하나의 장부: 칸마다 쌓인 양(밑그림 안팎 모두), 찍은 도장 수와 그중 주문한 색으로 찍은 수 */
export interface Ledger {
  dose: Float32Array;
  stamps: number;
  toned: number;
}

/** 밑그림의 조각 하나: 얼굴의 어느 쪽(0 왼쪽·1 오른쪽), 긴 쪽으로 몇 번째 토막, 짧은 쪽으로 몇 번째 토막인가 */
export interface Part {
  side: 0 | 1;
  /** 긴 쪽으로 몇 번째(가로로 긴 것은 화면 왼쪽부터, 세로로 긴 것은 위부터)와 모두 몇 토막 */
  column: number;
  columns: number;
  /** 짧은 쪽으로 몇 번째(위·바깥부터)와 모두 몇 토막 */
  row: number;
  rows: number;
  /** 세로로 긴 자리인가(콧대·쉐딩) */
  isTall: boolean;
  /** 이 조각의 칸 수 */
  size: number;
}

/** 제품이 올라가야 하는 자리 */
export interface Target {
  /** 밑그림: 채워야 하는 칸 */
  cells: Uint8Array;
  /** 칸마다 '밖'으로 세는 무게(0~100): 밑그림과 그 둘레는 0, 멀어질수록 커지고, 눈알처럼 묻으면 안 되는 곳은 100 */
  cost: Uint8Array;
  /** 칸마다 '모양을 벗어났다'고 세는 무게(0~100): cost 보다 훨씬 좁게 봐준다 — 체크가 아니라 점수를 가른다 */
  stray: Uint8Array;
  /** 칸마다 조각 번호 + 1(밑그림 밖은 0) */
  part: Uint8Array;
  parts: readonly Part[];
  /** 얼굴 왼쪽·오른쪽을 따로 채우는 자리인가 */
  isSided: boolean;
  /** 표의 가로 칸 수 */
  width: number;
}

/** 제품마다 다른 문턱: 조각 하나를 이만큼 덮어야 발랐다고 치고(pass), 이만큼 덮으면 그 조각의 모양 점수가 가득 찬다(top) */
export interface Need {
  pass?: number;
  top?: number;
  /** 짧은 쪽 토막 수를 정해 둔다(없으면 붓 굵기를 보고 정한다) */
  rows?: 1 | 2;
  /** 긴 쪽 토막 수를 정해 둔다(없으면 길이를 보고 3이나 4) */
  columns?: number;
  /** 모양을 벗어나도 더 봐주는 몫: 붓이 자리보다 커서 곱게 발라도 조금은 넘는 것들(섀도·마스카라) */
  spare?: number;
  /** 밖에 묻은 넓이가 이만큼을 넘으면 면봉을 권한다(없으면 SPILL_LIMIT) */
  mess?: number;
  /** 봐주는 몫을 넘어 이만큼 더 벗어나면 깔끔함이 반이 된다(없으면 STRAY_HALF). 자리가 가늘수록 크게 잡는다 — 조금만 비껴도 넓이의 몫은 크게 뛴다 */
  half?: number;
}

/** 붓 한 번: 가운데(층 px), 반지름, 올라오는 양, 주문한 색인가 */
export interface Dab {
  x: number;
  y: number;
  radius: number;
  amount: number;
  isToned: boolean;
}

/** 밖에 묻은 것이 어느 쪽 밑그림의 어디에 몰렸나 */
export interface SpillSpot {
  side: 0 | 1;
  where: "above" | "below" | "inner" | "outer";
}

/** 지금까지 바른 것을 읽은 값 */
export interface Reading {
  /** 조각마다 덮은 몫(0~1) */
  fills: readonly number[];
  parts: readonly Part[];
  /** 왼쪽·오른쪽을 채운 정도(0~1): 조각마다 가득 찬 데까지를 1 로 본 평균 — 고리가 이것을 보인다 */
  sides: readonly [number, number];
  /** 밑그림 전체에서 덮은 몫(0~1) */
  cover: number;
  /** 밖에 묻은 넓이 ÷ 밑그림 넓이 */
  spill: number;
  /** 모양을 벗어난 넓이 ÷ 밑그림 넓이(좁게 잰 것 — 점수가 이것을 본다) */
  stray: number;
  /** 밖에 묻은 것이 몰린 곳(안 묻었으면 null) */
  spillAt: SpillSpot | null;
  /** 주문한 색으로 댄 붓질의 몫(0~1) */
  tone: number;
  /** 붓을 대 보기는 했나 */
  isTouched: boolean;
  /** 조각 하나를 이만큼 덮어야 발랐다고 친다 · 이만큼이면 가득 */
  pass: number;
  top: number;
  /** 모양을 벗어나도 이만큼까지는 점수를 안 깎는다 */
  spare: number;
  /** 거기서 이만큼 더 벗어나면 깔끔함이 반이 된다 */
  half: number;
  /** 밖에 묻은 넓이가 이만큼을 넘으면 면봉을 권한다 */
  mess: number;
}

/** 조각 하나를 이만큼 덮어야 발랐다고 친다 */
export const PART_PASS = 0.5;
/** 조각 하나를 이만큼 덮으면 그 조각은 가득 찬 것이다 */
export const PART_TOP = 0.8;
/** 밖에 묻은 넓이가 밑그림의 이만큼을 넘으면 면봉을 권한다 */
const SPILL_LIMIT = 0.45;
/** 모양을 벗어난 것이 이만큼까지는 손이 떨린 것으로 보고, 거기서 이만큼 더 벗어나면 깔끔함이 반으로 떨어진다 */
const STRAY_FREE = 0.02,
  STRAY_HALF = 0.2;
/** 밖으로 세는 무게의 가장 큰 값 */
export const FULL_COST = 100;
/** 조각을 이만큼도 못 덮었으면 그 조각의 모양 점수는 0 이다 */
const PART_FLOOR = 0.3;
/** 가는 펜도 장부에서는 이 반지름(층 px)으로 본다 — 선을 살짝 비껴 그은 손을 봐준다 */
const MIN_REACH = 10;
/** 주문한 색으로 친 붓질이 이 몫을 넘어야 색을 맞춘 것이다 */
export const TONE_SHARE = 0.6;
/** 색을 못 맞춘 가지는 아무리 곱게 발라도 이 점수를 넘지 못한다 */
export const TONE_CAP = 60;
/** 별 하나·둘·셋이 붙는 점수. 별이 없으면 삐뚤게 바른 것이다 */
const STAR_FROM = [40, 60, 85] as const;
/** 이 점수부터는 흠을 짚지 않는다 */
export const FLAWLESS = 90;

/** 빈 장부 */
export function newLedger(grid: Grid): Ledger {
  const cells = grid.w * grid.h;
  const dose = new Float32Array(cells);
  return { dose, stamps: 0, toned: 0 };
}

/** 장부의 사본(되돌리기용) */
export function copyLedger(ledger: Ledger): Ledger {
  return { ...ledger, dose: ledger.dose.slice() };
}

/** 붓 한 번을 장부에 적는다. 가운데에 많이, 가장자리로 갈수록 적게 쌓인다. 밑그림 밖이어도 묻은 대로 적는다 */
export function pour(ledger: Ledger, grid: Grid, dab: Dab) {
  ledger.stamps += 1;
  if (dab.isToned) ledger.toned += 1;
  eachCell(grid, dab, (index, closeness) => {
    ledger.dose[index] += dab.amount * closeness;
  });
}

/** 지우개(면봉)가 지나간 자리의 양을 비운다 */
export function wipe(ledger: Ledger, grid: Grid, dab: Pick<Dab, "x" | "y" | "radius">) {
  eachCell(grid, dab, (index) => {
    ledger.dose[index] = 0;
  });
}

/** 장부를 읽는다. enough 는 한 칸이 '덮였다'고 칠 양 */
export function read(ledger: Ledger, target: Target, need: Need, enough: number): Reading {
  const { parts } = target,
    filled = parts.map(() => 0);
  let out = 0,
    astray = 0;
  for (let index = 0; index < ledger.dose.length; index += 1) {
    if (ledger.dose[index] < enough) continue;
    const part = target.part[index];
    if (part > 0) filled[part - 1] += 1;
    else {
      out += target.cost[index] / FULL_COST;
      astray += target.stray[index] / FULL_COST;
    }
  }
  const pass = need.pass ?? PART_PASS,
    top = need.top ?? PART_TOP;
  const fills = parts.map((part, index) => filled[index] / Math.max(1, part.size)),
    whole = parts.reduce((sum, part) => sum + part.size, 0),
    covered = filled.reduce((sum, count) => sum + count, 0),
    area = Math.max(1, whole);
  const sideShare = (side: 0 | 1): number => {
    const mine = fills.filter((_fill, index) => !target.isSided || parts[index].side === side),
      shares = mine.map((fill) => Math.min(1, fill / top)),
      sum = shares.reduce((total, share) => total + share, 0);
    return mine.length > 0 ? sum / mine.length : 0;
  };
  const sides = [sideShare(0), sideShare(1)] as const;
  const tone = ledger.stamps > 0 ? ledger.toned / ledger.stamps : 0,
    spillAt = astray > 0 ? spillSpot(ledger, target, enough) : null;
  return {
    fills,
    parts,
    sides,
    cover: covered / area,
    spill: out / area,
    stray: astray / area,
    spillAt,
    tone,
    isTouched: ledger.stamps > 0,
    pass,
    top,
    spare: STRAY_FREE + (need.spare ?? 0),
    half: need.half ?? STRAY_HALF,
    mess: need.mess ?? SPILL_LIMIT,
  };
}

/** 밖에 묻은 칸들(밖으로 세는 자리에서 덮인 칸) — 화면이 그 자리를 짚어 보여 준다 */
export function spiltCells(ledger: Ledger, target: Target, enough: number): number[] {
  const found: number[] = [];
  for (let index = 0; index < ledger.dose.length; index += 1) {
    if (ledger.dose[index] >= enough && target.cost[index] > 0) found.push(index);
  }
  return found;
}

/** 발랐나: 조각마다 발랐다고 칠 만큼 덮었다. 곱게 발랐는지는 점수(별)가 말한다 — 삐뚤어도 바른 것은 바른 것이라 손이 갇히지 않는다 */
export function isApplied(reading: Reading): boolean {
  return reading.fills.length > 0 && reading.fills.every((fill) => fill >= reading.pass);
}

/** 점수에 붙는 별(0~3). 0 이면 삐뚤게 바른 것 */
export function starsOf(score: number): number {
  return STAR_FROM.filter((from) => score >= from).length;
}

/** 그쪽(0 왼쪽·1 오른쪽) 조각은 다 발랐다고 칠 만큼 덮었나 */
export function isSideFilled(reading: Reading, side: 0 | 1): boolean {
  const mine = reading.fills.filter((_fill, index) => reading.parts[index].side === side);
  return mine.length > 0 && mine.every((fill) => fill >= reading.pass);
}

/** 밑그림 밖에 많이 묻었나(면봉을 권한다) */
export function isMessy(reading: Reading): boolean {
  return reading.spill > reading.mess;
}

/** 한 가지의 점수를 이루는 것(각 0~1): 밑그림을 덮은 정도 · 모양을 지킨 정도 · 색 */
export interface Marks {
  shape: number;
  neat: number;
  tone: number;
}

/** 한 가지를 어떻게 발랐나를 셋으로 나눠 본다 */
export function marksOf(reading: Reading): Marks {
  if (!reading.isTouched || reading.fills.length === 0) return { shape: 0, neat: 0, tone: 0 };
  const room = reading.top - PART_FLOOR,
    shares = reading.fills.map((fill) => clamp01((fill - PART_FLOOR) / room)),
    sum = shares.reduce((total, share) => total + share, 0),
    shape = sum / shares.length;
  // 조금 벗어난 것은 조금, 많이 벗어난 것은 크게 깎되 0 으로 뚝 떨어지지는 않는다
  const beyond = reading.stray - reading.spare,
    over = Math.max(0, beyond) / reading.half,
    neat = 1 / (1 + over * over);
  const isToned = reading.tone >= TONE_SHARE,
    tone = isToned ? 1 : reading.tone;
  return { shape, neat, tone };
}

/** 한 가지를 얼마나 잘 발랐나(0~100): 밑그림을 덮은 만큼에서 밖에 묻은 만큼을 깎는다. 주문한 색이 아니면 TONE_CAP 을 넘지 못한다 */
export function stepScore(reading: Reading, hasTone: boolean): number {
  const marks = marksOf(reading),
    outOf100 = marks.shape * marks.neat * 100,
    score = Math.round(outOf100),
    isOffTone = hasTone && marks.tone < 1;
  return isOffTone ? Math.min(TONE_CAP, score) : score;
}

/** 한 가지에서 가장 아쉬웠던 것: 덜 덮은 조각 · 밖에 묻은 자리 · 색. 흠잡을 데 없으면 null */
export type Flaw =
  { kind: "gap"; part: Part } | { kind: "spill"; at: SpillSpot } | { kind: "tone" } | null;

/** 점수를 가장 많이 깎은 것을 짚는다(끝 카드가 품목과 자리로 말한다) */
export function flawOf(reading: Reading, hasTone: boolean): Flaw {
  if (stepScore(reading, hasTone) >= FLAWLESS) return null;
  const marks = marksOf(reading),
    shapeLoss = 1 - marks.shape,
    neatLoss = 1 - marks.neat,
    isOffTone = hasTone && marks.tone < 1,
    uncapped = marks.shape * marks.neat * 100;
  // 색 때문에 눌린 점수면 색을 짚는다
  if (isOffTone && uncapped > TONE_CAP) return { kind: "tone" };
  if (neatLoss > shapeLoss && reading.spillAt) return { kind: "spill", at: reading.spillAt };
  const lowest = Math.min(...reading.fills),
    at = reading.fills.indexOf(lowest);
  return { kind: "gap", part: reading.parts[at] };
}

/** 시간을 넉넉히 남기고 찍으면 얹는 점수 */
export const RUSH_BONUS = 10;

/** 한 판의 점수(0~100): 가지마다의 점수 평균에, 시간을 남긴 몫(rush 0~1)을 얹고, 주문을 어긴 수(하지 말라는 것을 했다·색이 다르다)만큼 깎는다 */
export function roundScore(steps: readonly number[], rush: number, avoided: number): number {
  if (steps.length === 0) return 0;
  const sum = steps.reduce((total, score) => total + score, 0),
    mean = sum / steps.length,
    raw = mean * 0.9 + rush * RUSH_BONUS - avoided * 8,
    rounded = Math.round(raw),
    floored = Math.max(0, rounded);
  return Math.min(100, floored);
}

/* ─── 내부 ─────────────────────────── */

function clamp01(value: number): number {
  const floored = Math.max(0, value);
  return Math.min(1, floored);
}

// 밖에 묻은 칸들의 가운데가, 가까운 쪽 밑그림에서 보아 어느 쪽인가
function spillSpot(ledger: Ledger, target: Target, enough: number): SpillSpot | null {
  const grid = { w: target.width };
  const spilt: number[] = [];
  for (let index = 0; index < ledger.dose.length; index += 1) {
    if (ledger.dose[index] >= enough && target.stray[index] > 0) spilt.push(index);
  }
  if (spilt.length === 0) return null;
  const out = centreOf(spilt, grid.w),
    middle = grid.w / 2,
    side = !target.isSided || out.x < middle ? 0 : 1;
  const mine: number[] = [];
  for (let index = 0; index < target.cells.length; index += 1) {
    if (target.cells[index] === 0) continue;
    const isMine = !target.isSided || (index % grid.w < middle ? 0 : 1) === side;
    if (isMine) mine.push(index);
  }
  if (mine.length === 0) return null;
  const core = centreOf(mine, grid.w),
    dx = (out.x - core.x) / Math.max(1, core.spanX),
    dy = (out.y - core.y) / Math.max(1, core.spanY);
  if (Math.abs(dy) >= Math.abs(dx)) return { side, where: dy < 0 ? "above" : "below" };
  // 얼굴 한가운데 쪽이 안쪽이다
  const isTowardMiddle = out.x < middle ? dx > 0 : dx < 0;
  return { side, where: isTowardMiddle ? "inner" : "outer" };
}

function centreOf(
  cells: readonly number[],
  width: number,
): { x: number; y: number; spanX: number; spanY: number } {
  let sumX = 0,
    sumY = 0,
    minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const index of cells) {
    const column = index % width,
      row = (index - column) / width;
    sumX += column;
    sumY += row;
    minX = Math.min(minX, column);
    maxX = Math.max(maxX, column);
    minY = Math.min(minY, row);
    maxY = Math.max(maxY, row);
  }
  const count = Math.max(1, cells.length);
  return {
    x: sumX / count,
    y: sumY / count,
    spanX: (maxX - minX + 1) / 2,
    spanY: (maxY - minY + 1) / 2,
  };
}

// 붓이 닿는 칸마다 부른다. closeness 는 가운데 1 → 가장자리 0
function eachCell(
  grid: Grid,
  dab: Pick<Dab, "x" | "y" | "radius">,
  run: (index: number, closeness: number) => void,
) {
  const reach = Math.max(MIN_REACH, grid.cell, dab.radius),
    lastColumn = grid.w - 1,
    lastRow = grid.h - 1,
    minX = dab.x - reach,
    maxX = dab.x + reach,
    minY = dab.y - reach,
    maxY = dab.y + reach;
  const cellOf = (at: number) => Math.floor(at / grid.cell);
  const left = cellOf(minX),
    right = cellOf(maxX),
    top = cellOf(minY),
    bottom = cellOf(maxY);
  const fromX = Math.max(0, left),
    toX = Math.min(lastColumn, right),
    fromY = Math.max(0, top),
    toY = Math.min(lastRow, bottom);
  for (let row = fromY; row <= toY; row += 1) {
    for (let column = fromX; column <= toX; column += 1) {
      const dx = (column + 0.5) * grid.cell - dab.x,
        dy = (row + 0.5) * grid.cell - dab.y,
        far = (dx * dx + dy * dy) / (reach * reach);
      if (far > 1) continue;
      const index = row * grid.w + column;
      const closeness = 1 - far;
      run(index, closeness);
    }
  }
}

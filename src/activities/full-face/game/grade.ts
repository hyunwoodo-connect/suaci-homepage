// 채점: 제품마다 '어디에 얼마나' 발랐는지를 성긴 표에 쌓아 두고, 제자리를 고르게 덮었는지를 본다.
// 붓질 수가 아니라 색이 넉넉히 쌓인 칸의 넓이를 세므로 한 자리를 두드리거나 얼굴 전체를 휘저어서는 깨지 않는다

/** 성긴 표의 크기: 가로·세로 칸 수와 한 칸의 한 변(층 px) */
export interface Grid {
  w: number;
  h: number;
  cell: number;
}

/** 제품 하나의 장부: 칸마다 쌓인 양, 제자리 근처에 댄 붓질 수와 엉뚱한 데 댄 붓질 수, 주문한 색으로 댄 붓질 수 */
export interface Ledger {
  dose: Float32Array;
  hits: number;
  misses: number;
  toned: number;
  /** 제자리 안에 쌓인 양과 밖으로 샌 양 */
  kept: number;
  spilt: number;
  /** 엉뚱한 데 댄 붓질로 흘린 양(제자리 둘레 밖이라 칸에는 안 쌓인다) */
  stray: number;
}

/** 제품이 올라가야 하는 자리: cells 는 제자리, near 는 그 둘레까지(여기 밖에 대면 엉뚱한 데) */
export interface Target {
  cells: Uint8Array;
  near: Uint8Array;
  /** 얼굴 왼쪽·오른쪽을 따로 채워야 하나 */
  isSided: boolean;
}

/** 발랐다고 치는 넓이: 제자리의 몇 분의 일(share) 또는 칸 수(cells) */
export type Need = ({ share: number } | { cells: number }) & {
  /** 제자리의 이만큼을 덮으면 모양 점수가 가득 찬다(가는 선처럼 다 덮기 어려운 것은 낮춘다) */
  top?: number;
};

/** 붓 한 번: 가운데(층 px), 반지름, 올라오는 양, 주문한 색인가 */
export interface Dab {
  x: number;
  y: number;
  radius: number;
  amount: number;
  isToned: boolean;
}

/** 지금까지 바른 것을 읽은 값 */
export interface Reading {
  /** 왼쪽·오른쪽이 채워진 정도(1 이면 넉넉하다) */
  sides: readonly [number, number];
  /** 엉뚱한 데 댄 붓질의 몫(0~1) */
  off: number;
  /** 주문한 색으로 댄 붓질의 몫(0~1) */
  tone: number;
  /** 붓을 대 보기는 했나 */
  isTouched: boolean;
  /** 제자리 모양을 얼마나 덮었나(0~1): 발랐다고 치는 넓이에서 0, 거의 다 덮으면 1 */
  depth: number;
  /** 올린 양 가운데 제자리 밖으로 샌 몫(0~1) */
  spill: number;
}

/** 엉뚱한 데 댄 붓질이 이 몫을 넘으면 발랐다고 치지 않는다 */
export const OFF_LIMIT = 0.25;
/** 올린 양 가운데 제자리 밖으로 샌 몫이 이만큼을 넘어도 발랐다고 치지 않는다(문질러서 덮는 것을 막는다) */
export const SPILL_LIMIT = 0.55;
/** 새 획·지우개 한 번이 앞서 흘린 것을 이만큼 남긴다 */
const FORGIVE_KEEPS = 0.75,
  WIPE_KEEPS = 0.9;
/** 제자리의 이만큼을 덮으면 모양 점수가 가득 찬다 */
const COVER_TOP = 0.82;
/** 샌 몫이 이만큼까지는 붓이 커서 생기는 것으로 보고, 이만큼을 넘으면 깔끔함이 0 이다 */
const SPILL_FREE = 0.3,
  SPILL_WORST = 0.75;
/** 주문한 색으로 친 붓질이 이 몫을 넘어야 색을 맞춘 것이다 */
export const TONE_SHARE = 0.6;

/** 빈 장부 */
export function newLedger(grid: Grid): Ledger {
  const cells = grid.w * grid.h;
  const dose = new Float32Array(cells);
  return { dose, hits: 0, misses: 0, toned: 0, kept: 0, spilt: 0, stray: 0 };
}

/** 장부의 사본(되돌리기용) */
export function copyLedger(ledger: Ledger): Ledger {
  return { ...ledger, dose: ledger.dose.slice() };
}

/** 붓 한 번을 장부에 적는다. 가운데에 많이, 가장자리로 갈수록 적게 쌓인다 */
export function pour(ledger: Ledger, grid: Grid, target: Target, dab: Dab) {
  const acrossCells = dab.x / grid.cell,
    downCells = dab.y / grid.cell,
    column = Math.floor(acrossCells),
    row = Math.floor(downCells);
  const isInside = column >= 0 && row >= 0 && column < grid.w && row < grid.h,
    isNear = isInside && target.near[row * grid.w + column] > 0;
  if (!isNear) {
    ledger.misses += 1;
    eachCell(grid, dab, (_index, closeness) => {
      ledger.stray += dab.amount * closeness;
    });
    return;
  }
  ledger.hits += 1;
  if (dab.isToned) ledger.toned += 1;
  eachCell(grid, dab, (index, closeness) => {
    const amount = dab.amount * closeness;
    ledger.dose[index] += amount;
    if (target.cells[index] > 0) ledger.kept += amount;
    else ledger.spilt += amount;
  });
}

/** 지우개가 지나간 자리의 양을 비운다. 샌 것을 지우면 그만큼 만회된다 */
export function wipe(
  ledger: Ledger,
  grid: Grid,
  target: Target,
  dab: Pick<Dab, "x" | "y" | "radius">,
) {
  eachCell(grid, dab, (index) => {
    const gone = ledger.dose[index];
    const isKept = target.cells[index] > 0,
      keptLeft = ledger.kept - gone,
      spiltLeft = ledger.spilt - gone;
    if (isKept) ledger.kept = Math.max(0, keptLeft);
    else ledger.spilt = Math.max(0, spiltLeft);
    ledger.dose[index] = 0;
  });
  fade(ledger, WIPE_KEEPS);
}

/** 새 획을 시작할 때: 앞서 엉뚱한 데 댄 것을 조금 잊는다(제대로 여러 번 다시 바르면 만회되게) */
export function forgive(ledger: Ledger) {
  fade(ledger, FORGIVE_KEEPS);
}

/** 장부를 읽는다. enough 는 한 칸이 '발렸다'고 칠 양 */
export function read(
  ledger: Ledger,
  grid: Grid,
  target: Target,
  need: Need,
  enough: number,
): Reading {
  const middle = grid.w / 2;
  const applied = [0, 0],
    total = [0, 0];
  for (let index = 0; index < target.cells.length; index += 1) {
    if (target.cells[index] === 0) continue;
    const side = index % grid.w < middle ? 0 : 1;
    total[side] += 1;
    if (ledger.dose[index] >= enough) applied[side] += 1;
  }
  const stamps = ledger.hits + ledger.misses,
    off = stamps > 0 ? ledger.misses / stamps : 0,
    tone = ledger.hits > 0 ? ledger.toned / ledger.hits : 0;
  const isTouched = ledger.hits > 0;
  const all = applied[0] + applied[1],
    whole = total[0] + total[1],
    wantedAll = "share" in need ? whole * need.share : need.cells,
    lost = ledger.spilt + ledger.stray,
    poured = ledger.kept + lost,
    spill = poured > 0 ? lost / poured : 0,
    top = need.top ?? COVER_TOP,
    // 모양 점수: 겨우 발랐다고 쳐 주는 넓이가 0, 제자리를 거의 다 덮으면 1
    cover = whole > 0 ? all / whole : 0,
    floor = whole > 0 ? wantedAll / whole : 0,
    gap = top - floor,
    room = Math.max(0.05, gap),
    above = (cover - floor) / room,
    capped = Math.min(1, above),
    depth = Math.max(0, capped);
  const rest = { off, tone, isTouched, depth, spill };
  if (!target.isSided) {
    const filled = wantedAll > 0 ? all / wantedAll : 0;
    return { sides: [filled, filled], ...rest };
  }
  const fill = (side: 0 | 1) => {
    const wanted = "share" in need ? total[side] * need.share : need.cells / 2;
    return wanted > 0 ? applied[side] / wanted : 0;
  };
  return { sides: [fill(0), fill(1)], ...rest };
}

/** 넉넉히, 제자리에 발랐나 */
export function isApplied(reading: Reading): boolean {
  return reading.sides[0] >= 1 && reading.sides[1] >= 1 && !isMessy(reading);
}

/** 엉뚱한 데 너무 많이 댔거나 제자리 밖으로 너무 많이 샜나(지우거나 제대로 덧발라야 풀린다) */
export function isMessy(reading: Reading): boolean {
  return reading.off > OFF_LIMIT || reading.spill > SPILL_LIMIT;
}

/** 한 가지의 점수를 이루는 것(각 0~1): 모양을 덮은 정도 · 좌우 고름 · 깔끔함 · 색 */
export interface Marks {
  shape: number;
  even: number;
  neat: number;
  tone: number;
}

/** 한 가지를 어떻게 발랐나를 넷으로 나눠 본다 */
export function marksOf(reading: Reading): Marks {
  const [left, right] = reading.sides,
    low = Math.min(left, right),
    high = Math.max(left, right);
  if (high <= 0) return { shape: 0, even: 0, neat: 0, tone: 0 };
  const span = SPILL_WORST - SPILL_FREE,
    over = (reading.spill - SPILL_FREE) / span,
    cappedOver = Math.min(1, over),
    spilt = Math.max(0, cappedOver),
    neat = (1 - spilt) * (1 - reading.off);
  const isToned = reading.tone >= TONE_SHARE,
    tone = isToned ? 1 : reading.tone;
  return { shape: reading.depth, even: low / high, neat, tone };
}

/** 넷 가운데 점수를 가장 많이 깎은 것(끝 카드가 이유를 한마디로 말한다) */
export function weakestOf(reading: Reading, hasTone: boolean): keyof Marks {
  const marks = marksOf(reading);
  const keys: (keyof Marks)[] = hasTone
    ? ["shape", "neat", "even", "tone"]
    : ["shape", "neat", "even"];
  return keys.reduce((worst, key) => (marks[key] < marks[worst] ? key : worst));
}

/** 한 가지를 얼마나 잘 발랐나(0~100). 발랐다고 치는 최소만 채우면 35점쯤에서 시작한다 */
export function stepScore(reading: Reading, hasTone: boolean): number {
  const marks = marksOf(reading);
  if (marks.even <= 0 && marks.shape <= 0 && marks.neat <= 0) return 0;
  const plain = marks.shape * 0.5 + marks.even * 0.15 + marks.neat * 0.35,
    withTone = marks.shape * 0.45 + marks.even * 0.1 + marks.neat * 0.3 + marks.tone * 0.15,
    score = hasTone ? withTone : plain;
  const outOf100 = score * 100;
  return Math.round(outOf100);
}

/** 한 판의 점수(0~100): 가지마다의 점수 평균에, 막판을 제때 끝낸 몫을 얹고, 하지 말라는 것을 한 만큼 깎는다 */
export function roundScore(steps: readonly number[], rush: number, avoided: number): number {
  if (steps.length === 0) return 0;
  const sum = steps.reduce((total, score) => total + score, 0),
    mean = sum / steps.length,
    raw = mean * 0.9 + rush * 10 - avoided * 8,
    rounded = Math.round(raw),
    floored = Math.max(0, rounded);
  return Math.min(100, floored);
}

/* ─── 내부 ─────────────────────────── */

// 엉뚱한 데 댄 붓질 수와 흘린 양을 keeps 만큼만 남긴다
function fade(ledger: Ledger, keeps: number) {
  const left = ledger.misses * keeps;
  ledger.misses = Math.floor(left);
  ledger.stray *= keeps;
}

// 붓이 닿는 칸마다 부른다. closeness 는 가운데 1 → 가장자리 0
function eachCell(
  grid: Grid,
  dab: Pick<Dab, "x" | "y" | "radius">,
  run: (index: number, closeness: number) => void,
) {
  const reach = Math.max(grid.cell, dab.radius),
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

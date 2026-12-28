import { GOAL } from "./kinds";
import { CELLS } from "./round";

// 화면 크기 → 서랍·고양이·양말 자리. 그림과 떨어져 있어 폰 크기별로 시험한다.
// 위에서부터: 틀의 판(시계) → 서랍(넣은 켤레가 보인다)과 고양이 → 한 줄 띠(말이 뜬다) → 양말 판(엄지 쪽인 아래에 붙인다).
// 세운 폰은 세 칸씩 크게 깐다 — 네 칸이면 칸이 작아지고 판 위쪽이 통째로 빈다. 눕힌 폰은 여덟 칸씩 두 줄(높이가 모자라다)

/** 네모 하나 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 한 점, 또는 옮기는 만큼 */
export interface Point {
  x: number;
  y: number;
}

/** 한 화면의 자리 */
export interface Layout {
  cols: number;
  rows: number;
  /** 양말 한 칸의 한 변(px) */
  cell: number;
  board: Box;
  drawer: Box;
  /** 서랍 속 한 칸의 한 변과 한 줄의 칸 수 */
  slot: number;
  slotsPerRow: number;
  /** 고양이 머리의 가운데와 반지름 */
  cat: { x: number; y: number; r: number };
  /** 말이 뜨는 띠의 가운데 높이 */
  stripY: number;
}

/** 자리를 바꾸는 두 장이 옆으로 비켜서는 폭(칸의 한 변에 대한 비) — 비스듬히 엇갈릴 때도 안 겹치려면 0.71 보다 커야 한다 */
const SWAP_SIDESTEP = 0.78;
/** 자리를 바꿀 때 띄운 한 장이 커지는 만큼 */
const SWAP_SWELL = 0.14;
/** 끝 장면의 침대가 놓이는 높이(화면 높이에 대한 비) — 끝 화면의 글(가운데)이 그 위에 얹혀도 가리지 않는 자리 */
const BED_TOP = 0.6;
/** 틀의 위 판과 단추가 차지하는 높이 */
const TOP = 68;
const STRIP = 48;
const EDGE = 12;

/** 화면 크기로 자리를 잡는다(safeBottom: 아래 안전 영역) */
export function layoutFor(width: number, height: number, safeBottom = 0): Layout {
  const isWide = width > height,
    cols = isWide ? 8 : 3,
    rows = rowsFor(CELLS, cols),
    // 세운 폰은 서랍을 두 줄로 나눈다
    slotsPerRow = isWide ? GOAL : rowsFor(GOAL, 2),
    slotRows = rowsFor(GOAL, slotsPerRow);
  const inner = width - EDGE * 2,
    catRoom = inner * 0.2,
    drawerW = inner - catRoom,
    slotByWidth = drawerW / slotsPerRow,
    slotMax = isWide ? 34 : 40,
    slot = Math.min(slotByWidth, slotMax),
    drawerH = slot * slotRows + 12;
  const boardTop = TOP + drawerH + STRIP,
    room = height - boardTop - EDGE - safeBottom,
    cellByHeight = room / rows,
    cellByWidth = inner / cols,
    cell = Math.min(cellByHeight, cellByWidth, 128),
    boardW = cell * cols,
    boardH = cell * rows;
  const board: Box = {
    x: (width - boardW) / 2,
    y: height - EDGE - safeBottom - boardH,
    w: boardW,
    h: boardH,
  };
  const drawer: Box = { x: EDGE, y: TOP, w: slot * slotsPerRow + 12, h: drawerH },
    catR = Math.min(catRoom, drawerH) * 0.36,
    cat = { x: width - EDGE - catRoom / 2, y: TOP + drawerH / 2 + catR * 0.2, r: catR };
  return {
    cols,
    rows,
    cell,
    board,
    drawer,
    slot,
    slotsPerRow,
    cat,
    stripY: TOP + drawerH + STRIP / 2,
  };
}

/** 자리 번호 → 네모. 0 번이 맨 아랫줄 왼쪽이고 위로 올라간다 */
export function cellBox(layout: Layout, index: number): Box {
  const col = index % layout.cols,
    rowsUp = index / layout.cols,
    fromBottom = Math.floor(rowsUp),
    row = layout.rows - 1 - fromBottom;
  return {
    x: layout.board.x + col * layout.cell,
    y: layout.board.y + row * layout.cell,
    w: layout.cell,
    h: layout.cell,
  };
}

/** 서랍 속 n 번째 칸의 네모 */
export function slotBox(layout: Layout, index: number): Box {
  const col = index % layout.slotsPerRow,
    rowsDown = index / layout.slotsPerRow,
    row = Math.floor(rowsDown);
  return {
    x: layout.drawer.x + 6 + col * layout.slot,
    y: layout.drawer.y + 6 + row * layout.slot,
    w: layout.slot,
    h: layout.slot,
  };
}

/** 자리를 바꾸는 양말이 벗어나면 안 되는 네모: 서랍 조금 아래부터 양말 판의 아래 여백 반까지, 옆은 화면 끝에서 조금 안쪽 */
export function swapBounds(layout: Layout, width: number): Box {
  const top = layout.drawer.y + layout.drawer.h + EDGE / 2,
    bottom = layout.board.y + layout.board.h + EDGE / 2;
  return { x: EDGE / 2, y: top, w: width - EDGE, h: bottom - top };
}

/**
 * 자리를 바꾸는 두 장이 가장 멀리 비켜섰을 때 옮겨 있는 만큼. a 는 from 에서 to 로, b 는 to 에서 from 으로 간다.
 * 가는 길의 직각으로 서로 반대쪽에 서므로 지나칠 때 겹치지 않는다. bounds 밖으로 나가면 둘을 같이 안쪽으로 민다(둘 사이의 틈은 그대로다)
 */
export function swapArcs(from: Box, to: Box, bounds: Box): { a: Point; b: Point } {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy) || 1,
    reach = from.w * SWAP_SIDESTEP,
    sideX = (-dy / length) * reach,
    sideY = (dx / length) * reach,
    spanX = Math.abs(sideX),
    spanY = Math.abs(sideY),
    midX = (from.x + to.x) / 2,
    midY = (from.y + to.y) / 2,
    left = midX - spanX,
    right = midX + spanX + from.w,
    top = midY - spanY,
    bottom = midY + spanY + from.h,
    maxX = bounds.x + bounds.w,
    maxY = bounds.y + bounds.h,
    pushX = pushInside(left, right, bounds.x, maxX),
    pushY = pushInside(top, bottom, bounds.y, maxY);
  return {
    a: { x: sideX + pushX, y: sideY + pushY },
    b: { x: pushX - sideX, y: pushY - sideY },
  };
}

/**
 * 자리를 바꾸는 중(t 0..1)의 네모: 먼저 옆으로 비켜서고 → 건너가고 → 제자리로 든다. arc 는 swapArcs 가 준 것.
 * swapArcs 는 엇갈리는 한가운데만 bounds 안에 넣는다 — 비켜선 채 떠나고 닿는 양 끝은 여기서 한 장씩 bounds 안에 가둔다(가장자리를 타고 간다)
 */
export function swapBox(from: Box, to: Box, arc: Point, t: number, bounds: Box): Box {
  const crossing = (t - 0.2) / 0.6,
    along = smooth(crossing),
    aside = sidestep(t),
    x = from.x + (to.x - from.x) * along + arc.x * aside,
    y = from.y + (to.y - from.y) * along + arc.y * aside,
    maxX = bounds.x + bounds.w - to.w,
    maxY = bounds.y + bounds.h - to.h;
  return { x: held(x, bounds.x, maxX), y: held(y, bounds.y, maxY), w: to.w, h: to.h };
}

/** 자리를 바꾸는 중(t 0..1) 띄운 한 장의 배율 — 커진 쪽이 위로 지나간다 */
export function swapSwell(t: number): number {
  return 1 + SWAP_SWELL * sidestep(t);
}

/** 끝 장면의 자리: 화면 가운데의 큰 서랍(칸마다의 네모)과 그 아래 침대(높이는 너비의 0.6). 눕힌 폰은 침대가 오른쪽 절반에 놓인다 — 왼쪽 절반은 끝 화면의 글 자리다 */
export function closingBoxes(
  width: number,
  height: number,
): { drawer: Box; slots: Box[]; bed: Box } {
  const isWide = width > height,
    perRow = isWide ? 9 : 6,
    rows = rowsFor(GOAL, perRow),
    mostOfWidth = width * 0.8,
    widest = Math.min(mostOfWidth, 420),
    slotByWidth = (widest - 12) / perRow,
    slotByHeight = (height * 0.3 - 12) / rows,
    slot = Math.min(slotByWidth, slotByHeight),
    drawerW = slot * perRow + 12,
    drawerH = slot * rows + 12,
    drawer: Box = {
      x: (width - drawerW) / 2,
      y: height * 0.36 - drawerH / 2,
      w: drawerW,
      h: drawerH,
    },
    slots = Array.from({ length: GOAL }, (_, index): Box => {
      const col = index % perRow,
        rowsDown = index / perRow,
        row = Math.floor(rowsDown);
      return { x: drawer.x + 6 + col * slot, y: drawer.y + 6 + row * slot, w: slot, h: slot };
    });
  const underDrawer = drawer.y + drawerH + 20,
    lowEnough = height * BED_TOP,
    bedTop = Math.max(underDrawer, lowEnough),
    room = height - bedTop - EDGE,
    widthByRoom = room / 0.6,
    half = width / 2,
    bedMost = isWide ? half - EDGE * 2 : drawerW,
    bedW = Math.min(bedMost, widthByRoom),
    centerX = isWide ? width * 0.75 : half,
    bed: Box = { x: centerX - bedW / 2, y: bedTop, w: bedW, h: bedW * 0.6 };
  return { drawer, slots, bed };
}

/** 점이 네모 안인가 */
export function isInside(box: Box, x: number, y: number): boolean {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

// 0..1 을 천천히 떠나 천천히 닿게
function smooth(value: number): number {
  const floored = Math.max(0, value),
    t = Math.min(1, floored);
  return t * t * (3 - 2 * t);
}

// 옆으로 비켜선 정도(0..1): 처음 0.3 동안 나가고, 마지막 0.3 동안 돌아온다
function sidestep(t: number): number {
  const leaving = t / 0.3,
    returning = (t - 0.7) / 0.3;
  return smooth(leaving) * (1 - smooth(returning));
}

// value 를 min..max 안에(자리가 모자라면 min 쪽에 붙인다)
function held(value: number, min: number, max: number): number {
  const capped = Math.min(value, max);
  return Math.max(capped, min);
}

// low..high 가 min..max 안에 들게 밀 만큼(다 못 들면 낮은 쪽을 맞춘다)
function pushInside(low: number, high: number, min: number, max: number): number {
  if (low < min) return min - low;
  if (high > max) return max - high;
  return 0;
}

// count 개를 한 줄에 perRow 개씩 놓을 때의 줄 수
function rowsFor(count: number, perRow: number): number {
  const rows = count / perRow;
  return Math.ceil(rows);
}

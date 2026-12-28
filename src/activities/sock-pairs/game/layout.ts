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

/** 끝 장면의 자리: 화면 가운데의 큰 서랍(칸마다의 네모)과 그 아래 침대(높이는 너비의 0.6) */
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
  const bedTop = drawer.y + drawerH + 20,
    room = height - bedTop - EDGE,
    widthByRoom = room / 0.6,
    bedW = Math.min(drawerW, widthByRoom),
    bed: Box = { x: (width - bedW) / 2, y: bedTop, w: bedW, h: bedW * 0.6 };
  return { drawer, slots, bed };
}

/** 점이 네모 안인가 */
export function isInside(box: Box, x: number, y: number): boolean {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

// count 개를 한 줄에 perRow 개씩 놓을 때의 줄 수
function rowsFor(count: number, perRow: number): number {
  const rows = count / perRow;
  return Math.ceil(rows);
}

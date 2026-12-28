import { GOAL } from "./kinds";
import { CELLS } from "./round";

// 화면 크기 → 서랍·고양이·양말 자리. 그림과 떨어져 있어 폰 크기별로 시험한다.
// 위에서부터: 틀의 판(시계) → 서랍(넣은 켤레가 보인다)과 고양이 → 한 줄 띠(말이 뜬다) → 양말 판(엄지 쪽인 아래에 붙인다)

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
    cols = isWide ? 8 : 4,
    rows = CELLS / cols,
    slotsPerRow = isWide ? GOAL : GOAL / 2,
    slotRows = GOAL / slotsPerRow;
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
    cell = Math.min(cellByHeight, cellByWidth, 104),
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

/** 점이 네모 안인가 */
export function isInside(box: Box, x: number, y: number): boolean {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

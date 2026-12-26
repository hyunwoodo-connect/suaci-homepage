import {
  BALL_RADIUS,
  CELL_HEIGHT,
  CELL_WIDTH,
  COLS,
  GOAL,
  ROW0_Y,
  ROWS,
  START_NOTES,
} from "./rules";

// 벽의 칸과 포스트잇: 어디에 무엇이 붙어 있나, 어디가 비었나

/** 포스트잇의 종류: 보통 · 급한 일(두 번 맞아야 떨어진다) · 공이 셋으로 · 쿠션이 넓게 · 둘레까지 우수수 */
export type NoteKind = "plain" | "urgent" | "multi" | "wide" | "burst";

/** 벽에 붙은 포스트잇 한 장 */
export interface Note {
  id: number;
  col: number;
  row: number;
  kind: NoteKind;
  /** 떨어지기까지 맞아야 하는 수 */
  hp: number;
}

/** 처음 붙어 있는 자리(맨 위 줄부터). 아래 두 줄이 성겨서 첫 공이 금방 맞히고, 위쪽은 꽉 차 있다 */
const START_ROWS: readonly string[] = [
  ".XX..XX.",
  "XXXXXXXX",
  "XXXXXXXX",
  "XX.XX.XX",
  "XXXXXXXX",
  "..X..X..",
  "........",
];
/** 종류별 수: 처음 붙은 것과 나중에 붙는 것 각각에 고루 섞는다 */
const HALF_DECK: readonly (readonly [NoteKind, number])[] = [
  ["urgent", 9],
  ["multi", 2],
  ["wide", 1],
  ["burst", 2],
];

/** 붙어 있는 장수 */
export function countNotes(cells: readonly (Note | null)[]): number {
  let count = 0;
  for (const note of cells) if (note) count += 1;
  return count;
}

/** 칸의 가운데(m) */
export function cellX(col: number): number {
  return (col - (COLS - 1) / 2) * CELL_WIDTH;
}

/** 칸의 가운데 높이(m) */
export function cellY(row: number): number {
  return ROW0_Y + row * CELL_HEIGHT;
}

/** 목표 장수만큼의 종류를 차례대로: 앞의 절반이 처음 벽, 뒤의 절반이 나중에 붙는 것 */
export function kindDeck(rand: () => number): NoteKind[] {
  const later = GOAL - START_NOTES,
    first = shuffled(START_NOTES, rand),
    rest = shuffled(later, rand);
  return [...first, ...rest];
}

/** 처음 벽: deck 의 앞에서부터 종류를 받아 붙인다 */
export function startCells(deck: readonly NoteKind[]): (Note | null)[] {
  const cells: (Note | null)[] = new Array<Note | null>(COLS * ROWS).fill(null);
  let id = 0;
  START_ROWS.forEach((line, fromTop) => {
    const row = ROWS - 1 - fromTop;
    for (let col = 0; col < COLS; col += 1) {
      if (line[col] !== "X") continue;
      const kind = deck[id];
      id += 1;
      cells[row * COLS + col] = { id, col, row, kind, hp: kind === "urgent" ? 2 : 1 };
    }
  });
  return cells;
}

/** 새로 붙일 수 있는 칸들: 비어 있고 공이 지나가는 중이 아닌 곳 */
export function freeCells(
  cells: readonly (Note | null)[],
  balls: readonly { x: number; y: number }[],
): number[] {
  const free: number[] = [];
  const nearX = CELL_WIDTH / 2 + BALL_RADIUS + 0.06,
    nearY = CELL_HEIGHT / 2 + BALL_RADIUS + 0.06;
  for (let cell = 0; cell < cells.length; cell += 1) {
    if (cells[cell]) continue;
    const col = cell % COLS,
      row = (cell - col) / COLS,
      x = cellX(col),
      y = cellY(row);
    const isBusy = balls.some((b) => Math.abs(b.x - x) < nearX && Math.abs(b.y - y) < nearY);
    if (!isBusy) free.push(cell);
  }
  return free;
}

/* ─── 내부 ─────────────────────────── */

function shuffled(count: number, rand: () => number): NoteKind[] {
  const kinds: NoteKind[] = [];
  for (const [kind, many] of HALF_DECK) for (let i = 0; i < many; i += 1) kinds.push(kind);
  while (kinds.length < count) kinds.push("plain");
  for (let i = kinds.length - 1; i > 0; i -= 1) {
    const roll = rand() * (i + 1),
      j = Math.floor(roll),
      kept = kinds[i];
    kinds[i] = kinds[j];
    kinds[j] = kept;
  }
  return kinds;
}

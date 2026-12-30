// 방: 9×15 칸. 가구와 충전대가 막고, 나머지는 청소기가 다닌다. 칸은 번호(y × COLS + x) 하나로 가리킨다

/** 방의 가로·세로 칸 수 */
export const COLS = 9;
/** 방의 세로 칸 수 */
export const ROWS = 15;

/** 청소기가 가는 쪽 */
export type Dir = "up" | "down" | "left" | "right";
/** 네 쪽 모두 */
export const DIRS: readonly Dir[] = ["up", "right", "down", "left"];

const STEP: Readonly<Record<Dir, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const OPPOSITE: Readonly<Record<Dir, Dir>> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

/** 방 하나 */
export interface Room {
  /** 칸마다: 가구나 충전대라 못 들어가는가 */
  blocked: readonly boolean[];
  /** 가구만(충전대는 빼고) — 그릴 때 가른다 */
  furniture: readonly boolean[];
  /** 청소기가 깨어나는 칸(방 한가운데) */
  start: number;
  /** 충전대의 칸 */
  dock: number;
  /** 충전대 바로 앞 칸 — 끝나면 여기를 거쳐 들어간다 */
  door: number;
}

// # 가구 · D 충전대 · . 바닥. 한가운데(4,7)에서 위아래로 세 칸, 양옆으로 두 칸은 늘 비운다(첫 묶음의 자리)
const PLANS: readonly (readonly string[])[] = [
  [
    "###.....#",
    "###......",
    ".........",
    "......##.",
    "......##.",
    "#........",
    "#........",
    "#........",
    "#........",
    ".........",
    "......#..",
    "..#...#..",
    ".........",
    "........#",
    "....D....",
  ],
  [
    "#......##",
    "#......##",
    ".........",
    ".##......",
    ".##......",
    ".........",
    "........#",
    "........#",
    "........#",
    ".#.......",
    "......#..",
    ".........",
    "..##.....",
    "#........",
    "....D....",
  ],
  [
    "..###....",
    "........#",
    "........#",
    ".#....#..",
    ".........",
    ".........",
    "##.......",
    ".........",
    ".......##",
    ".......##",
    ".#.......",
    "......#..",
    "..#......",
    ".........",
    "#...D...#",
  ],
];

/** 고를 수 있는 방의 수 */
export const PLAN_COUNT = PLANS.length;

/** 칸 번호 */
export function cellAt(x: number, y: number): number {
  return y * COLS + x;
}

/** 칸의 가로 자리 */
export function xOf(cell: number): number {
  return cell % COLS;
}

/** 칸의 세로 자리 */
export function yOf(cell: number): number {
  const row = cell / COLS;
  return Math.floor(row);
}

/** 반대쪽 */
export function opposite(dir: Dir): Dir {
  return OPPOSITE[dir];
}

/** 그쪽으로 한 칸 간 칸(방 밖이면 null) */
export function stepFrom(cell: number, dir: Dir): number | null {
  const [dx, dy] = STEP[dir],
    x = xOf(cell) + dx,
    y = yOf(cell) + dy;
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return null;
  return cellAt(x, y);
}

/** 그쪽으로 한 칸의 가로·세로 걸음 */
export function stride(dir: Dir): readonly [number, number] {
  return STEP[dir];
}

/** 두 칸 사이를 가로세로로만 잰 거리 */
export function gap(a: number, b: number): number {
  const dx = xOf(a) - xOf(b),
    dy = yOf(a) - yOf(b);
  return Math.abs(dx) + Math.abs(dy);
}

/** plan 번째 방. isMirrored 면 좌우를 뒤집는다(길이는 그대로라 기록이 달라지지 않는다) */
export function buildRoom(plan: number, isMirrored: boolean): Room {
  const rows = PLANS[plan % PLAN_COUNT];
  const blocked: boolean[] = [],
    furniture: boolean[] = [];
  let dock = 0;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const from = isMirrored ? COLS - 1 - x : x,
        mark = rows[y][from];
      if (mark === "D") dock = cellAt(x, y);
      blocked.push(mark !== ".");
      furniture.push(mark === "#");
    }
  }
  const middleX = (COLS - 1) / 2,
    middleY = (ROWS - 1) / 2;
  return {
    blocked,
    furniture,
    start: cellAt(middleX, middleY),
    dock,
    door: dock - COLS,
  };
}

/** 청소기가 들어갈 수 있는 칸인가(방 밖 null 도 아니다) */
export function isOpen(room: Room, cell: number | null): cell is number {
  return cell !== null && !room.blocked[cell];
}

/**
 * from 에서 칸마다 몇 칸 걸리나(못 가면 -1). avoid 의 칸은 막힌 것으로 친다(양말).
 * from 자신이 avoid 에 있어도 거기서 출발한다
 */
export function distancesFrom(room: Room, from: number, avoid?: ReadonlySet<number>): number[] {
  const far: number[] = new Array<number>(COLS * ROWS).fill(-1);
  far[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const dir of DIRS) {
      const next = stepFrom(cell, dir);
      if (!isOpen(room, next) || far[next] !== -1 || avoid?.has(next)) continue;
      far[next] = far[cell] + 1;
      queue.push(next);
    }
  }
  return far;
}

/** from 에서 to 까지 가장 짧은 길(from 은 빼고 to 까지). 길이 없으면 빈 배열 */
export function pathBetween(room: Room, from: number, to: number): number[] {
  const far = distancesFrom(room, to);
  if (far[from] < 0) return [];
  const path: number[] = [];
  let cell = from;
  while (cell !== to) {
    const here = cell;
    const closer = DIRS.map((dir) => stepFrom(here, dir)).find(
      (next) => isOpen(room, next) && far[next] === far[here] - 1,
    );
    if (closer === undefined || closer === null) return [];
    path.push(closer);
    cell = closer;
  }
  return path;
}

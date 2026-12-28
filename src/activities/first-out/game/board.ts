// 주차장 한 판의 모양과, 차를 밀 때 지키는 것. 그림과 떨어진 순수 함수라 풀이 탐색·판정·테스트가 같이 쓴다.
// 칸은 왼쪽 위가 (0, 0), x 는 오른쪽, y 는 아래. 출구는 내 차가 선 줄의 맨 위다

/** 주차장의 가로·세로 칸 수 */
export const SIZE = 6;

/** 칸 하나 */
export interface Cell {
  x: number;
  y: number;
}

/** 차 한 대. 선 방향으로만 밀린다 — lane 은 움직이지 않는 쪽의 줄, at 은 미는 쪽에서 머리가 있는 칸 */
export interface Car {
  axis: "x" | "y";
  lane: number;
  at: number;
  length: number;
}

/** 한 판: 차들(첫째가 내 차, 늘 세로)과 못 미는 기둥들 */
export interface Board {
  cars: readonly Car[];
  pillars: readonly Cell[];
}

/** 차 한 대를 미는 한 수: 몇째 차를 어느 칸으로 */
export interface Move {
  car: number;
  to: number;
}

/** 차가 밀릴 수 있는 칸의 범위(지금 자리 포함) */
export interface Reach {
  min: number;
  max: number;
}

const CELLS = SIZE * SIZE;

/** 내 차의 번호 */
export const MINE = 0;

/** 글자로 적은 판을 읽는다: "y232 x012 p14" — 방향·줄·머리 칸·길이, p 는 기둥의 x·y. 첫째가 내 차 */
export function readBoard(text: string): Board {
  const cars: Car[] = [],
    pillars: Cell[] = [];
  for (const token of text.split(" ")) {
    const kind = token[0],
      digits = [...token.slice(1)].map(Number);
    if (kind === "p") pillars.push({ x: digits[0], y: digits[1] });
    else if (kind === "x" || kind === "y")
      cars.push({ axis: kind, lane: digits[0], at: digits[1], length: digits[2] });
  }
  return { cars, pillars };
}

/** 판을 글자로 적는다(readBoard 의 반대) */
export function writeBoard(board: Board): string {
  const cars = board.cars.map((car) => `${car.axis}${car.lane}${car.at}${car.length}`),
    pillars = board.pillars.map((cell) => `p${cell.x}${cell.y}`);
  return [...cars, ...pillars].join(" ");
}

/** 차가 차지한 칸들(머리부터) */
export function cellsOf(car: Car): Cell[] {
  const cells: Cell[] = [];
  for (let k = 0; k < car.length; k += 1) {
    const along = car.at + k,
      cell = car.axis === "x" ? { x: along, y: car.lane } : { x: car.lane, y: along };
    cells.push(cell);
  }
  return cells;
}

/** 칸마다 무엇이 있나: 차의 번호, 기둥은 PILLAR, 빈칸은 EMPTY. 겹치거나 밖에 나간 것이 있으면 null */
export function occupancy(board: Board): Int8Array | null {
  const grid = new Int8Array(CELLS).fill(EMPTY);
  const put = (cell: Cell, what: number): boolean => {
    const isInside = cell.x >= 0 && cell.x < SIZE && cell.y >= 0 && cell.y < SIZE;
    const spot = cell.y * SIZE + cell.x;
    if (!isInside || grid[spot] !== EMPTY) return false;
    grid[spot] = what;
    return true;
  };
  for (const cell of board.pillars) if (!put(cell, PILLAR)) return null;
  for (const [index, car] of board.cars.entries())
    for (const cell of cellsOf(car)) if (!put(cell, index)) return null;
  return grid;
}

/** 기둥이 선 칸 · 빈칸(occupancy 의 값) */
export const PILLAR = -2,
  EMPTY = -1;

/** 이 차가 지금 밀릴 수 있는 범위. 다른 차·기둥·벽 앞에서 멈춘다 — 넘어가지 못한다 */
export function reachOf(board: Board, index: number): Reach {
  const grid = occupancy(board),
    car = board.cars[index];
  if (!grid) return { min: car.at, max: car.at };
  const isFree = (along: number): boolean => {
    if (along < 0 || along >= SIZE) return false;
    const spot = car.axis === "x" ? car.lane * SIZE + along : along * SIZE + car.lane;
    return grid[spot] === EMPTY;
  };
  // 머리 앞칸과 꼬리 뒤칸이 비어 있는 동안 한 칸씩 넓힌다
  let before = car.at - 1,
    after = car.at + car.length;
  while (isFree(before)) before -= 1;
  while (isFree(after)) after += 1;
  return { min: before + 1, max: after - car.length };
}

/** 차를 to 칸으로 민 판. 갈 수 없는 칸(막힘·벽 밖·칸 사이)이면 그대로 돌려준다 */
export function slide(board: Board, move: Move): Board {
  const car = board.cars[move.car];
  if (!car || !Number.isInteger(move.to)) return board;
  const reach = reachOf(board, move.car);
  if (move.to < reach.min || move.to > reach.max || move.to === car.at) return board;
  const cars = board.cars.map((each, index) =>
    index === move.car ? { ...each, at: move.to } : each,
  );
  return { cars, pillars: board.pillars };
}

/** 차를 toward 쪽(-1 머리 쪽, 1 꼬리 쪽)으로 밀면 굴러가 서는 칸. 막혀 있으면 지금 칸 */
export function rollTo(board: Board, index: number, toward: -1 | 1): number {
  const reach = reachOf(board, index);
  return toward < 0 ? reach.min : reach.max;
}

/** 내 차가 출구(맨 윗칸)에 닿았나 */
export function isOut(board: Board): boolean {
  return board.cars[MINE].at === 0;
}

/** 좌우로 뒤집은 판 — 같은 어려움의 다른 판 */
export function mirror(board: Board): Board {
  const last = SIZE - 1;
  const cars = board.cars.map((car) =>
    car.axis === "y"
      ? { ...car, lane: last - car.lane }
      : { ...car, at: SIZE - car.length - car.at },
  );
  const pillars = board.pillars.map((cell) => ({ x: last - cell.x, y: cell.y }));
  return { cars, pillars };
}

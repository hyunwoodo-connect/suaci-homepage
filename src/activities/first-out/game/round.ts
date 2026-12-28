import type { Board, Car, Cell, Move, Reach } from "./board";
import { isOut, MINE, reachOf, SIZE, slide } from "./board";
import {
  BUMP_PUSH,
  EXIT_FLICK,
  FIRST_HINT_WAIT_MS,
  GRAB_REACH,
  HINT_AGAIN_MS,
  HINT_WAIT_MS,
  LEAVE_MS,
} from "./rules";
import { solve } from "./solver";

// 한 판의 판정: 차를 잡고·끌고·놓는 것과, 층이 넘어가고 깨는 때. 그림을 모른다 — 자리는 칸, 시간은 받은 ms.
// 차는 손이 어디로 튀든 막힌 데까지만 가고(겹쳐 지나가지 못한다), 한 번에 한 손가락만 듣는다

/** 지금 손에 잡힌 차 */
export interface Held {
  car: number;
  pointer: number;
  /** 잡은 때의 칸 */
  from: number;
  /** 지금 끌려와 있는 자리(칸 사이일 수 있다) */
  at: number;
  /** 막힌 쪽으로 더 민 만큼(칸, 부호는 방향) — 막은 것을 덜컹이게 한다 */
  push: number;
  reach: Reach;
  // 손가락과 차 머리 사이(칸)
  grip: number;
}

/** 놓은 결과: 안 움직였다 · 한 수 뒀다 · 내 차가 층을 빠져나갔다 · 마지막 층까지 다 빠져나갔다 */
export type Dropped = "none" | "moved" | "out" | "cleared";

/** 한 판(세 층). boards 는 지하 3층부터 */
export class Round {
  floorAt = 0;
  board: Board;
  held: Held | null = null;
  /** 내 차가 빠져나가 다음 층을 기다리는 중인가(이때는 손을 듣지 않는다) */
  isLeaving = false;
  isCleared = false;
  /** 시계를 켠 때 — 처음으로 차를 잡은 순간 */
  startedAt: number | null = null;
  /** 마지막 층을 빠져나간 때 */
  clearedAt: number | null = null;
  /** 둔 수 */
  moves = 0;
  private leftAt = 0;
  // 풀이에 마지막으로 다가선 때 · 그때 남아 있던 수 · 마지막으로 차를 민 때
  private progressAt: number | null = null;
  private leftThen: number;
  private movedAt = 0;
  // 짚어 준 수가 화면에 나와 있었나 · 그 수를 따라와서 다가선 것인가
  private isShown = false;
  private isLed = false;
  // 지금 자리에서의 풀이. 차를 밀면 비운다(null) — 풀이 탐색은 짚어 줄 때가 됐을 때만 돈다
  private way: Move[] | null;

  constructor(private readonly boards: readonly Board[]) {
    this.board = boards[0];
    this.way = solve(this.board) ?? [];
    this.leftThen = this.way.length;
  }

  /** 걸린 시간(ms) — 벽시계로 흐른다. 깬 뒤에는 멈춘다 */
  elapsed(now: number): number {
    if (this.startedAt === null) return 0;
    return (this.clearedAt ?? now) - this.startedAt;
  }

  /** 다음 층(넘어가는 동안 미리 그린다). 마지막 층이면 null */
  get nextBoard(): Board | null {
    return this.boards[this.floorAt + 1] ?? null;
  }

  /** 빠져나가기 시작한 지 얼마나 됐나(0..1). 넘어가는 중이 아니면 0 */
  leaving(now: number): number {
    if (!this.isLeaving) return 0;
    const ratio = (now - this.leftAt) / LEAVE_MS;
    return Math.min(1, ratio);
  }

  /** spot(칸, 소수) 근처의 차를 잡는다. 잡았으면 true — 첫 잡기에 시계가 켜진다 */
  grab(pointer: number, spot: Cell, now: number): boolean {
    if (this.held || this.isLeaving || this.isCleared) return false;
    const index = carNear(this.board, spot);
    if (index === null) return false;
    const car = this.board.cars[index],
      along = alongOf(car, spot);
    this.held = {
      car: index,
      pointer,
      from: car.at,
      at: car.at,
      push: 0,
      reach: reachOf(this.board, index),
      grip: along - car.at,
    };
    if (this.startedAt === null) {
      this.startedAt = now;
      this.progressAt = now;
    }
    return true;
  }

  /** 잡은 손가락이 spot 으로 갔다. 차는 막힌 데까지만 따라간다 */
  drag(pointer: number, spot: Cell) {
    const held = this.held;
    if (!held || held.pointer !== pointer) return;
    const car = this.board.cars[held.car],
      want = alongOf(car, spot) - held.grip,
      capped = Math.min(held.reach.max, want);
    held.at = Math.max(held.reach.min, capped);
    held.push = want - held.at;
  }

  /** 잡은 손가락을 뗐다. 차는 가장 가까운 칸에 선다 */
  release(pointer: number, now: number): Dropped {
    const held = this.held;
    if (!held || held.pointer !== pointer) return "none";
    this.held = null;
    const to = this.restOf(held),
      after = slide(this.board, { car: held.car, to });
    if (after === this.board) return "none";
    this.board = after;
    this.moves += 1;
    this.movedAt = now;
    this.way = null;
    if (!isOut(after)) return "moved";
    this.isLeaving = true;
    this.leftAt = now;
    if (this.nextBoard) return "out";
    this.isCleared = true;
    this.clearedAt = now;
    return "cleared";
  }

  /** 시간이 흘렀다. 다음 층이 열렸으면 true */
  tick(now: number): boolean {
    const next = this.nextBoard;
    if (!this.isLeaving || !next || now - this.leftAt < LEAVE_MS) return false;
    this.isLeaving = false;
    this.floorAt += 1;
    this.board = next;
    this.way = null;
    this.leftThen = Infinity;
    this.progressAt = now;
    this.isShown = false;
    this.isLed = false;
    return true;
  }

  /** 짚어 줄 다음 한 수. 아직 손을 안 댔으면 바로, 그 뒤로는 한동안 풀이에 못 다가섰을 때만 */
  hint(now: number): Move | null {
    if (this.held || this.isLeaving || this.isCleared) return null;
    if (this.progressAt !== null && now - this.progressAt < this.hintWait()) return null;
    this.way ??= solve(this.board) ?? [];
    // 지난번에 봤을 때보다 풀이에 가까워졌으면 잘 가고 있는 것 — 마지막으로 민 때부터 다시 기다린다
    if (this.progressAt !== null && this.way.length < this.leftThen) {
      this.leftThen = this.way.length;
      this.progressAt = this.movedAt;
      this.isLed = this.isShown;
      this.isShown = false;
      if (now - this.progressAt < this.hintWait()) return null;
    }
    this.isShown = true;
    return this.way[0] ?? null;
  }

  /** 손에 잡힌 차를 지금 막고 있는 것: 차의 번호, 기둥·벽이면 "wall". 세게 밀고 있지 않으면 null */
  blocker(): number | "wall" | null {
    const held = this.held;
    if (!held || Math.abs(held.push) < BUMP_PUSH) return null;
    const car = this.board.cars[held.car],
      rest = Math.round(held.at),
      beyond = held.push < 0 ? rest - 1 : rest + car.length,
      spot = car.axis === "x" ? { x: beyond, y: car.lane } : { x: car.lane, y: beyond };
    return carAt(this.board, spot) ?? "wall";
  }

  /* ─── 내부 ─────────────────────────── */

  private hintWait(): number {
    if (this.floorAt === 0) return FIRST_HINT_WAIT_MS;
    return this.isLed ? HINT_AGAIN_MS : HINT_WAIT_MS;
  }

  // 놓은 차가 설 칸. 길이 뚫린 내 차는 조금만 밀어도 출구까지 간다
  private restOf(held: Held): number {
    const isMineFree = held.car === MINE && held.reach.min === 0;
    if (isMineFree && held.at <= held.from - EXIT_FLICK) return 0;
    return Math.round(held.at);
  }
}

/* ─── 내부 ─────────────────────────── */

// 차가 미는 쪽으로 본 자리
function alongOf(car: Car, spot: Cell): number {
  return car.axis === "x" ? spot.x : spot.y;
}

// 그 칸(칸 번호)에 선 차의 번호
function carAt(board: Board, spot: Cell): number | null {
  if (!isInside(spot)) return null;
  const middle = { x: spot.x + 0.5, y: spot.y + 0.5 },
    index = board.cars.findIndex((car) => gapTo(car, middle) === 0);
  return index < 0 ? null : index;
}

function isInside(spot: Cell): boolean {
  return spot.x >= 0 && spot.x < SIZE && spot.y >= 0 && spot.y < SIZE;
}

// spot 에서 가장 가까운 차(GRAB_REACH 안). 없으면 null
function carNear(board: Board, spot: Cell): number | null {
  let best: number | null = null,
    bestGap = GRAB_REACH;
  for (const [index, car] of board.cars.entries()) {
    const gap = gapTo(car, spot);
    if (gap > bestGap) continue;
    // 같은 거리면 먼저 찾은 것 — 차 위를 누른 것(0)이 늘 이긴다
    if (best !== null && gap === bestGap) continue;
    best = index;
    bestGap = gap;
  }
  return best;
}

// spot 에서 차의 네모까지의 거리(칸). 차 위면 0
function gapTo(car: Car, spot: Cell): number {
  const isAcross = car.axis === "x",
    left = isAcross ? car.at : car.lane,
    top = isAcross ? car.lane : car.at,
    right = left + (isAcross ? car.length : 1),
    bottom = top + (isAcross ? 1 : car.length);
  const toLeft = left - spot.x,
    toRight = spot.x - right,
    toTop = top - spot.y,
    toBottom = spot.y - bottom;
  const dx = Math.max(toLeft, 0, toRight),
    dy = Math.max(toTop, 0, toBottom);
  return Math.hypot(dx, dy);
}

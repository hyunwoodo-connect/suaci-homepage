import type { Board, Car, Cell, Move, Reach } from "./board";
import { isOut, MINE, reachOf, SIZE, slide } from "./board";
import type { Pushes } from "./pushes";
import { countPush, NO_PUSHES, topUp } from "./pushes";
import { ROLL_MOVES, rollIn } from "./roll";
import {
  BUMP_PUSH,
  CALL_MAX_MS,
  CALL_MORE_MS,
  CALL_MS,
  CAREFUL_MOVE_MS,
  EXIT_FLICK,
  FIRST_HINT_WAIT_MS,
  FLOORS,
  GRAB_REACH,
  HINT_AGAIN_MS,
  HINT_WAIT_MS,
  LEAVE_MS,
  NUDGE_WAIT_MS,
  ROLL_MS,
  ROLL_SPARE,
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

/**
 * 놓은 결과: 안 움직였다 · 한 수 뒀다 · 길을 뚫었는데 차가 굴러와 다시 막는다 · 밀기를 다 써서 전화가 온다 ·
 * 내 차가 층을 빠져나갔다 · 마지막 층까지 다 빠져나갔다
 */
export type Dropped = "none" | "moved" | "rolled" | "called" | "out" | "cleared";

/** 판마다 달리 줄 수 있는 것 */
export interface RoundOptions {
  /** 층마다 전화가 오기 전까지 밀 수 있는 횟수(null 은 제한 없음). 안 주면 rules 의 FLOORS 대로 */
  pushes?: readonly (number | null)[];
  /**
   * 전화가 왔을 때 그 층에 새로 깔 판. isCareful 은 찬찬히 밀다가 받은 전화인가(쉬운 판을 깔아 줄 만한 손).
   * 안 주면 같은 판을 처음 모양으로 다시 깐다
   */
  redeal?: (floorAt: number, isCareful: boolean) => Board;
  /** 길이 뚫린 순간 차 한 대가 굴러와 다시 막는 층(한 판에 한 번). 안 주면 그런 일은 없다 */
  rollAt?: number;
}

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
  /** 전화가 와서 새 판이 깔리기를 기다리는 중인가(이때는 손을 듣지 않는다) */
  isCalled = false;
  /** 이번 판에 받은 전화의 수 */
  calls = 0;
  /** 전화가 끝나면 깔릴 판(전화 중이 아니면 null) */
  incoming: Board | null = null;
  /** 지금 굴러오고 있는 차와 굴러오기 전의 칸(굴러오는 동안만 — 이때는 손을 듣지 않는다) */
  rolling: { car: number; from: number } | null = null;
  private rolledAt = 0;
  private hasRolled = false;
  private readonly rollAt: number | null;
  private pushes: Pushes = NO_PUSHES;
  private calledAt = 0;
  private readonly budgets: readonly (number | null)[];
  private readonly redeal: (floorAt: number, isCareful: boolean) => Board;
  // 지금 판이 깔린 때와, 그때까지 둔 수
  private laidAt = 0;
  private laidMoves = 0;
  private leftAt = 0;
  // 풀이에 마지막으로 다가선 때 · 그때 남아 있던 수 · 마지막으로 차를 민 때
  private progressAt: number | null = null;
  private leftThen: number;
  private movedAt = 0;
  // 화면에 짚어 준 수(없으면 null) · 마지막으로 둔 수가 그 수를 그대로 따른 것인가
  private shown: Move | null = null;
  private isLed = false;
  // 지금 자리에서의 풀이. 차를 밀면 비운다(null) — 풀이 탐색은 짚어 줄 때가 됐을 때만 돈다
  private way: Move[] | null;

  constructor(
    private readonly boards: readonly Board[],
    options: RoundOptions = {},
  ) {
    this.budgets = options.pushes ?? FLOORS.map((floor) => floor.pushes);
    this.redeal = options.redeal ?? ((floorAt) => boards[floorAt]);
    this.rollAt = options.rollAt ?? null;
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

  /** 이 층에서 전화가 오기 전까지 밀 수 있는 횟수. 제한이 없는 층이면 null */
  get pushLimit(): number | null {
    return this.budgets[this.floorAt] ?? null;
  }

  /** 남은 밀기. 제한이 없는 층이면 null */
  get pushesLeft(): number | null {
    const limit = this.pushLimit;
    if (limit === null) return null;
    const left = limit - this.pushes.used;
    return Math.max(0, left);
  }

  /** 전화가 온 지 얼마나 됐나(0..1). 전화 중이 아니면 0 */
  calling(now: number): number {
    if (!this.isCalled) return 0;
    const ratio = (now - this.calledAt) / this.callMs();
    return Math.min(1, ratio);
  }

  /** 차가 굴러온 만큼(0..1). 굴러오는 중이 아니면 0 */
  rolled(now: number): number {
    if (!this.rolling) return 0;
    const ratio = (now - this.rolledAt) / ROLL_MS;
    return Math.min(1, ratio);
  }

  /** spot(칸, 소수) 근처의 차를 잡는다. 잡았으면 true — 첫 잡기에 시계가 켜진다 */
  grab(pointer: number, spot: Cell, now: number): boolean {
    if (this.held || this.isBusy) return false;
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
    // 게임이 짚어 준 대로 둔 수는 밀기로 세지 않는다 — 시킨 대로 밀었는데 전화가 오면 억울하다
    this.isLed = this.shown?.car === held.car && this.shown.to === to;
    if (!this.isLed) this.pushes = countPush(this.pushes, held.car, held.from, to);
    this.shown = null;
    this.movedAt = now;
    this.way = null;
    if (!isOut(after)) return this.settle(held.car, now);
    this.isLeaving = true;
    this.leftAt = now;
    if (this.nextBoard) return "out";
    this.isCleared = true;
    this.clearedAt = now;
    return "cleared";
  }

  /** 시간이 흘렀다. 새 판이 깔렸으면(다음 층이 열렸거나, 전화가 끝나 그 층이 다시 깔렸으면) true */
  tick(now: number): boolean {
    if (this.rolling && now - this.rolledAt >= ROLL_MS) this.rolling = null;
    if (this.isCalled) return this.hangUp(now);
    const next = this.nextBoard;
    if (!this.isLeaving || !next || now - this.leftAt < LEAVE_MS) return false;
    this.isLeaving = false;
    this.floorAt += 1;
    this.lay(next, now);
    return true;
  }

  /** 짚어 줄 다음 한 수. 아직 손을 안 댔으면 바로, 그 뒤로는 한동안 풀이에 못 다가섰을 때만 */
  hint(now: number): Move | null {
    if (this.held || this.isBusy) return null;
    if (this.stalled(now) < this.hintWait()) return null;
    this.way ??= solve(this.board) ?? [];
    this.shown = this.way[0] ?? null;
    return this.shown;
  }

  /**
   * 먼저 밀어야 할 차(번호)만 알려 준다 — 2·3층에서 한동안 못 다가섰을 때, 다음 한 수를 짚어 주기 전까지.
   * 어디로 밀지는 말하지 않는다. 첫 층은 짚어 주기가 더 빨라서 쓰지 않는다
   */
  nudge(now: number): number | null {
    if (this.held || this.isBusy || this.floorAt === 0 || this.progressAt === null) return null;
    const idle = this.stalled(now);
    if (idle < NUDGE_WAIT_MS || idle >= this.hintWait()) return null;
    return this.way?.[0]?.car ?? null;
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

  // 손을 듣지 않는 때: 층을 빠져나가는 중 · 전화 중 · 차가 굴러오는 중 · 다 깬 뒤
  private get isBusy(): boolean {
    return this.isLeaving || this.isCalled || this.rolling !== null || this.isCleared;
  }

  // 차를 밀고도 못 나갔을 때 벌어지는 일: 차가 굴러와 길을 다시 막거나, 전화가 오거나, 아무 일도 없거나
  private settle(moved: number, now: number): Dropped {
    if (this.rollsIn(moved, now)) return "rolled";
    return this.ring(now) ? "called" : "moved";
  }

  // 굴러오는 층에서 길이 처음 뚫렸으면 차 한 대가 굴러와 다시 막는다(한 판에 한 번)
  private rollsIn(moved: number, now: number): boolean {
    if (this.floorAt !== this.rollAt || this.hasRolled) return false;
    const rolled = rollIn(this.board, moved);
    if (!rolled) return false;
    this.board = rolled.board;
    this.rolling = { car: rolled.car, from: rolled.from };
    this.rolledAt = now;
    this.hasRolled = true;
    // 굴러온 것은 손의 탓이 아니다 — 찬찬히 밀어 온 손에게는 도로 밀고 나갈 밀기를 남겨 준다(마구 민 손에게는 아니다)
    const limit = this.pushLimit;
    if (limit !== null && this.isCareful(now)) this.pushes = topUp(this.pushes, limit, ROLL_SPARE);
    this.leftThen = ROLL_MOVES;
    this.progressAt = now;
    return true;
  }

  // 밀기를 다 쓰고도 길이 막혀 있으면 전화가 온다
  private ring(now: number): boolean {
    if (this.pushesLeft !== 0) return false;
    // 길이 뚫려 있으면 전화가 안 온다 — 내 차만 올리면 나가는데 거기서 끊기면 억울하다
    if (reachOf(this.board, MINE).min === 0) return false;
    this.isCalled = true;
    this.calledAt = now;
    this.calls += 1;
    const isCareful = this.isCareful(now);
    this.incoming = this.redeal(this.floorAt, isCareful);
    return true;
  }

  // 이 판을 찬찬히 밀어 왔나: 둔 수 하나에 평균 CAREFUL_MOVE_MS 넘게 썼나
  private isCareful(now: number): boolean {
    const spent = now - this.laidAt,
      made = this.moves - this.laidMoves;
    return spent >= made * CAREFUL_MOVE_MS;
  }

  private callMs(): number {
    const longer = CALL_MS + (this.calls - 1) * CALL_MORE_MS;
    return Math.min(CALL_MAX_MS, longer);
  }

  // 전화가 끝났으면 그 층에 새 판을 깐다
  private hangUp(now: number): boolean {
    if (!this.incoming || now - this.calledAt < this.callMs()) return false;
    this.isCalled = false;
    this.lay(this.incoming, now);
    this.incoming = null;
    return true;
  }

  // 새 판을 깐다: 밀기도, 짚어 주기를 기다리는 시간도 처음부터
  private lay(board: Board, now: number) {
    this.board = board;
    this.laidAt = now;
    this.laidMoves = this.moves;
    this.pushes = NO_PUSHES;
    this.way = null;
    this.leftThen = Infinity;
    this.progressAt = now;
    // 깔린 때부터 기다린다 — 앞 판의 마지막 수부터가 아니라
    this.movedAt = now;
    this.shown = null;
    this.isLed = false;
  }

  // 풀이에 못 다가선 채 흐른 시간(ms). 아직 손을 안 댔으면 끝없이 기다린 것으로 친다
  private stalled(now: number): number {
    if (this.progressAt === null) return Infinity;
    const idle = now - this.progressAt;
    // 풀이 탐색은 알려 줄 때가 됐을 때만 돈다
    if (idle < this.cueWait()) return idle;
    this.way ??= solve(this.board) ?? [];
    // 지난번에 봤을 때보다 풀이에 가까워졌으면 잘 가고 있는 것 — 마지막으로 민 때부터 다시 기다린다
    if (this.way.length < this.leftThen) {
      this.leftThen = this.way.length;
      this.progressAt = this.movedAt;
    }
    return now - this.progressAt;
  }

  // 가장 먼저 알려 주는 때: 2·3층은 먼저 밀 차를 깜빡이는 때, 첫 층은 짚어 주는 때
  private cueWait(): number {
    const hintWait = this.hintWait();
    return this.floorAt === 0 ? hintWait : Math.min(hintWait, NUDGE_WAIT_MS);
  }

  // 짚어 준 수를 따라온 손에게는 다음 수를 조금 일찍 짚는다(스스로 한 수 두면 다시 오래 기다린다)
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

import type { Board, Cell } from "./board";
import { isOut, rollTo, SIZE, slide } from "./board";
import { rollIn } from "./roll";
import {
  CALL_MAX_MS,
  CALL_MORE_MS,
  CALL_MS,
  FIRST_HINT_WAIT_MS,
  FLOP_MS,
  FLOPS_TO_CALL,
  GRAB_REACH,
  HINT_AGAIN_MS,
  HINT_WAIT_MS,
  LEAVE_MS,
  NUDGE_WAIT_MS,
  PUSH_MS,
  ROLL_MS,
} from "./rules";
import { solve } from "./solver";

// 한 판의 판정: 차를 미는 것과, 날이 넘어가고 깨는 때. 그림을 모른다 — 자리는 칸, 시간은 받은 ms.
// 민 차는 막히는 데까지 굴러간다. 막힌 쪽으로 밀면 엉덩방아고, 한 번 밀 때마다 몸이 잠깐 묶인다 —
// 그래서 보지 않고 마구 미는 손은 느리다(횟수를 세어 벌주지 않는다)

/** 한 번의 밀기: 몇째 차를 어느 쪽으로(-1 은 머리 쪽 = 왼쪽·위, 1 은 꼬리 쪽 = 오른쪽·아래) */
export interface Shove {
  car: number;
  toward: -1 | 1;
}

/**
 * 민 결과: 몸이 묶여 있어 못 밀었다 · 막힌 쪽이라 엉덩방아 · 엉덩방아가 이어져 전화가 왔다 · 차가 굴러갔다 ·
 * 길을 뚫었는데 사이드 풀린 차가 굴러온다 · 굴러오는 차를 붙잡았다 · 내 차가 빠져나갔다 · 금요일까지 다 빠져나갔다
 */
export type Pushed = "busy" | "flop" | "called" | "moved" | "rolled" | "caught" | "out" | "cleared";

/** 지금 굴러오고 있는 차: 번호 · 굴러오기 전의 칸 · 굴러오기 전의 판 */
export interface Rolling {
  car: number;
  from: number;
  before: Board;
}

/** 판마다 달리 줄 수 있는 것 */
export interface RoundOptions {
  /** 길이 뚫린 순간 차 한 대가 굴러오는 날(한 판에 한 번). 안 주면 그런 일은 없다 */
  rollAt?: number;
}

/** 한 판(닷새). boards 는 월요일부터 */
export class Round {
  dayAt = 0;
  board: Board;
  /** 내 차가 빠져나가 다음 날을 기다리는 중인가(이때는 손을 듣지 않는다) */
  isLeaving = false;
  isCleared = false;
  /** 시계를 켠 때 — 처음으로 차를 민 순간 */
  startedAt: number | null = null;
  /** 금요일을 빠져나간 때 */
  clearedAt: number | null = null;
  /** 굴린 수 */
  moves = 0;
  /** 이번 판에 찧은 엉덩방아의 수 */
  flops = 0;
  /** 전화를 받는 중인가(이때는 손을 듣지 않는다) */
  isCalled = false;
  /** 이번 판에 받은 전화의 수 */
  calls = 0;
  /** 지금 굴러오고 있는 차(굴러오는 동안만 — 이때는 그 차를 마주 미는 것만 듣는다) */
  rolling: Rolling | null = null;
  private rolledAt = 0;
  private hasRolled = false;
  private readonly rollAt: number | null;
  // 이어진 엉덩방아의 수 · 전화가 온 때 · 몸이 풀리는 때
  private streak = 0;
  private calledAt = 0;
  private freeAt = 0;
  private leftAt = 0;
  // 풀이에 마지막으로 다가선 때 · 그때 남아 있던 수 · 마지막으로 차를 민 때
  private progressAt: number | null = null;
  private leftThen: number;
  private movedAt = 0;
  // 화면에 짚어 준 밀기(없으면 null) · 마지막 밀기가 그것을 그대로 따른 것인가
  private shown: Shove | null = null;
  private isLed = false;
  // 지금 자리에서의 풀이. 차를 밀면 비운다(null) — 풀이 탐색은 짚어 줄 때가 됐을 때만 돈다
  private way: Shove[] | null;

  constructor(
    private readonly boards: readonly Board[],
    options: RoundOptions = {},
  ) {
    this.rollAt = options.rollAt ?? null;
    this.board = boards[0];
    this.way = wayOf(this.board);
    this.leftThen = this.way.length;
  }

  /** 걸린 시간(ms) — 벽시계로 흐른다. 깬 뒤에는 멈춘다 */
  elapsed(now: number): number {
    if (this.startedAt === null) return 0;
    return (this.clearedAt ?? now) - this.startedAt;
  }

  /** 다음 날의 판(넘어가는 동안 미리 세운다). 금요일이면 null */
  get nextBoard(): Board | null {
    return this.boards[this.dayAt + 1] ?? null;
  }

  /** 빠져나가기 시작한 지 얼마나 됐나(0..1). 넘어가는 중이 아니면 0 */
  leaving(now: number): number {
    if (!this.isLeaving) return 0;
    const ratio = (now - this.leftAt) / LEAVE_MS;
    return Math.min(1, ratio);
  }

  /** 전화를 받은 지 얼마나 됐나(0..1). 전화 중이 아니면 0 */
  calling(now: number): number {
    if (!this.isCalled) return 0;
    // 엉덩방아에서 일어나기 전에는 아직 안 울린다
    const ratio = (now - this.calledAt) / this.callMs(),
      rung = Math.max(0, ratio);
    return Math.min(1, rung);
  }

  /** 차가 굴러온 만큼(0..1). 굴러오는 중이 아니면 0 */
  rolled(now: number): number {
    if (!this.rolling) return 0;
    const ratio = (now - this.rolledAt) / ROLL_MS;
    return Math.min(1, ratio);
  }

  /** 몸이 묶여 있나(밀고 난 직후 · 엉덩방아 · 전화 · 넘어가는 중 · 다 깬 뒤) */
  isTied(now: number): boolean {
    return this.isLeaving || this.isCalled || this.isCleared || now < this.freeAt;
  }

  /** 차를 민다. 첫 밀기에 시계가 켜진다 */
  push(shove: Shove, now: number): Pushed {
    if (this.isTied(now) || !this.board.cars[shove.car]) return "busy";
    if (this.rolling) return this.catch(shove, now);
    if (this.startedAt === null) {
      this.startedAt = now;
      this.progressAt = now;
    }
    const to = rollTo(this.board, shove.car, shove.toward),
      after = slide(this.board, { car: shove.car, to });
    if (after === this.board) return this.flop(now);
    this.board = after;
    this.moves += 1;
    this.streak = 0;
    this.freeAt = now + PUSH_MS;
    this.isLed = this.shown?.car === shove.car && this.shown.toward === shove.toward;
    this.shown = null;
    this.movedAt = now;
    this.way = null;
    if (!isOut(after)) return this.rollsIn(shove.car, now) ? "rolled" : "moved";
    this.isLeaving = true;
    this.leftAt = now;
    if (this.nextBoard) return "out";
    this.isCleared = true;
    this.clearedAt = now;
    return "cleared";
  }

  /** 시간이 흘렀다. 다음 날의 판이 섰으면 true */
  tick(now: number): boolean {
    if (this.rolling && now - this.rolledAt >= ROLL_MS) this.rolling = null;
    if (this.isCalled && now - this.calledAt >= this.callMs()) this.isCalled = false;
    const next = this.nextBoard;
    if (!this.isLeaving || !next || now - this.leftAt < LEAVE_MS) return false;
    this.isLeaving = false;
    this.dayAt += 1;
    this.lay(next, now);
    return true;
  }

  /** 짚어 줄 다음 밀기. 아직 손을 안 댔으면 바로, 그 뒤로는 한동안 풀이에 못 다가섰을 때만 */
  hint(now: number): Shove | null {
    if (this.isTied(now) || this.rolling) return null;
    if (this.stalled(now) < this.hintWait()) return null;
    this.way ??= wayOf(this.board);
    this.shown = this.way[0] ?? null;
    return this.shown;
  }

  /**
   * 먼저 밀어야 할 차(번호)만 알려 준다 — 한동안 못 다가섰을 때, 다음 밀기를 짚어 주기 전까지.
   * 어느 쪽으로 밀지는 말하지 않는다. 월요일은 짚어 주기가 더 빨라서 쓰지 않는다
   */
  nudge(now: number): number | null {
    if (this.isTied(now) || this.rolling || this.dayAt === 0 || this.progressAt === null)
      return null;
    const idle = this.stalled(now);
    if (idle < NUDGE_WAIT_MS || idle >= this.hintWait()) return null;
    return this.way?.[0]?.car ?? null;
  }

  /* ─── 내부 ─────────────────────────── */

  // 굴러오는 차를 마주 밀면 붙잡는다 — 차는 제자리로 돌아가고 길은 뚫린 채다. 다른 밀기는 듣지 않는다
  private catch(shove: Shove, now: number): Pushed {
    const rolling = this.rolling;
    if (!rolling || shove.car !== rolling.car) return "busy";
    const came = this.board.cars[rolling.car].at - rolling.from;
    if (Math.sign(came) === shove.toward) return "busy";
    this.board = rolling.before;
    this.rolling = null;
    this.moves += 1;
    this.freeAt = now + PUSH_MS;
    this.movedAt = now;
    this.way = null;
    return "caught";
  }

  // 막힌 쪽으로 밀었다: 엉덩방아. 이어서 찧으면 전화가 온다
  private flop(now: number): Pushed {
    this.flops += 1;
    this.streak += 1;
    this.freeAt = now + FLOP_MS;
    if (this.streak < FLOPS_TO_CALL) return "flop";
    this.streak = 0;
    this.calls += 1;
    this.isCalled = true;
    // 일어나자마자 전화를 받는다
    this.calledAt = now + FLOP_MS;
    return "called";
  }

  // 굴러오는 날에 길이 처음 뚫렸으면 차 한 대가 굴러와 다시 막는다(한 판에 한 번)
  private rollsIn(moved: number, now: number): boolean {
    if (this.dayAt !== this.rollAt || this.hasRolled) return false;
    const rolled = rollIn(this.board, moved);
    if (!rolled) return false;
    this.rolling = { car: rolled.car, from: rolled.from, before: this.board };
    this.board = rolled.board;
    this.rolledAt = now;
    this.hasRolled = true;
    this.leftThen = Infinity;
    this.progressAt = now;
    return true;
  }

  private callMs(): number {
    const longer = CALL_MS + (this.calls - 1) * CALL_MORE_MS;
    return Math.min(CALL_MAX_MS, longer);
  }

  // 다음 날의 판을 세운다: 짚어 주기를 기다리는 시간도 처음부터
  private lay(board: Board, now: number) {
    this.board = board;
    this.streak = 0;
    this.way = null;
    this.leftThen = Infinity;
    this.progressAt = now;
    // 선 때부터 기다린다 — 앞 판의 마지막 밀기부터가 아니라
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
    this.way ??= wayOf(this.board);
    // 지난번에 봤을 때보다 풀이에 가까워졌으면 잘 가고 있는 것 — 마지막으로 민 때부터 다시 기다린다
    if (this.way.length < this.leftThen) {
      this.leftThen = this.way.length;
      this.progressAt = this.movedAt;
    }
    return now - this.progressAt;
  }

  // 가장 먼저 알려 주는 때: 먼저 밀 차가 들썩이는 때, 월요일은 짚어 주는 때
  private cueWait(): number {
    const hintWait = this.hintWait();
    return this.dayAt === 0 ? hintWait : Math.min(hintWait, NUDGE_WAIT_MS);
  }

  // 짚어 준 대로 따라온 손에게는 다음 것을 조금 일찍 짚는다(스스로 밀면 다시 오래 기다린다)
  private hintWait(): number {
    if (this.dayAt === 0) return FIRST_HINT_WAIT_MS;
    return this.isLed ? HINT_AGAIN_MS : HINT_WAIT_MS;
  }
}

/** spot(칸, 소수)에서 가장 가까운 차의 번호(GRAB_REACH 안). 없으면 null */
export function carNear(board: Board, spot: Cell): number | null {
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

/** 이 차를 toward 쪽으로 밀 때 바로 앞을 막고 있는 것: 차의 번호, 기둥·벽이면 "wall", 비어 있으면 null */
export function blockerOf(board: Board, shove: Shove): number | "wall" | null {
  const car = board.cars[shove.car],
    beyond = shove.toward < 0 ? car.at - 1 : car.at + car.length,
    spot = car.axis === "x" ? { x: beyond, y: car.lane } : { x: car.lane, y: beyond };
  const isInside = spot.x >= 0 && spot.x < SIZE && spot.y >= 0 && spot.y < SIZE;
  if (!isInside) return "wall";
  const middle = { x: spot.x + 0.5, y: spot.y + 0.5 },
    index = board.cars.findIndex((each) => gapTo(each, middle) === 0);
  if (index >= 0) return index;
  const isPillar = board.pillars.some((cell) => cell.x === spot.x && cell.y === spot.y);
  return isPillar ? "wall" : null;
}

/* ─── 내부 ─────────────────────────── */

// 지금 판의 풀이를 밀기의 순서로
function wayOf(start: Board): Shove[] {
  const shoves: Shove[] = [];
  let board = start;
  for (const move of solve(board) ?? []) {
    const toward = move.to < board.cars[move.car].at ? -1 : 1;
    shoves.push({ car: move.car, toward });
    board = slide(board, move);
  }
  return shoves;
}

// spot 에서 차의 네모까지의 거리(칸). 차 위면 0
function gapTo(car: Board["cars"][number], spot: Cell): number {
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

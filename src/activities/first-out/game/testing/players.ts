// 시계를 보며 한 판을 끝까지 미는 손들. 판정 테스트가 "어떤 손이 얼마나 걸리나"를 이것으로 잰다
import type { Board, Cell, Move } from "../board";
import { MINE, reachOf } from "../board";
import type { Dropped, Round } from "../round";
import { solve } from "../solver";

/** 테스트의 손가락 번호 */
export const FINGER = 1;

/** 차의 한가운데(칸, 소수) */
export function middleOf(board: Board, index: number): Cell {
  const car = board.cars[index],
    half = car.length / 2;
  return car.axis === "x"
    ? { x: car.at + half, y: car.lane + 0.5 }
    : { x: car.lane + 0.5, y: car.at + half };
}

/** 차를 잡아 by 칸만큼 끌고 놓는다 */
export function push(round: Round, index: number, by: number, now: number): Dropped {
  const from = middleOf(round.board, index),
    car = round.board.cars[index],
    to = car.axis === "x" ? { x: from.x + by, y: from.y } : { x: from.x, y: from.y + by };
  round.grab(FINGER, from, now);
  round.drag(FINGER, to);
  return round.release(FINGER, now);
}

/** 한 수를 그대로 둔다 */
export function play(round: Round, move: Move, now: number): Dropped {
  return push(round, move.car, move.to - round.board.cars[move.car].at, now);
}

/** 한 판을 민 결과: 걸린 초 · 받은 전화의 수 · 둔 수 · 다 깼나 */
export interface Played {
  seconds: number;
  calls: number;
  moves: number;
  isCleared: boolean;
}

/** 손이 포기하는 때(ms) */
const GIVE_UP_MS = 600000;
/** 짚어 준 수를 보고 따라 미는 데 걸리는 시간(ms) */
const FOLLOW_MS = 1500;

/** 기다리기만 하는 손: 스스로는 한 수도 안 두고, 다음 한 수를 짚어 줄 때까지 기다렸다가 그대로 따라 민다 */
export function waitAndFollow(round: Round): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += 100;
    round.tick(now);
    const move = round.hint(now);
    if (!move) continue;
    now += FOLLOW_MS;
    play(round, move, now);
  }
  return resultOf(round, now);
}

/** 서툰 손의 버릇: 한 수에 걸리는 시간(ms, 0.6~1.4배로 들쭉날쭉)과 헛미는 비율(0..1) */
export interface Habit {
  stepMs: number;
  miss: number;
}

/** 4번에 1번 헛미는 서툰 손 · 거의 반을 헛미는 많이 헤매는 손 */
export const CLUMSY: Habit = { stepMs: 3050, miss: 0.25 },
  LOST: Habit = { stepMs: 2550, miss: 0.45 };

/**
 * 스스로 푸는 서툰 손: 짚어 주기를 기다리지 않고 제 박자로 민다. 풀이의 다음 수를 두다가,
 * habit.miss 의 비율로 헛민다(내 차가 아닌 아무 차를 아무 칸으로)
 */
export function fumble(round: Round, habit: Habit, random: () => number): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += habit.stepMs * (0.6 + random() * 0.8);
    if (round.tick(now) || round.isLeaving || round.isCalled) continue;
    const move = random() < habit.miss ? strayMove(round.board, random) : solve(round.board)?.[0];
    if (move) play(round, move, now);
  }
  return resultOf(round, now);
}

function resultOf(round: Round, now: number): Played {
  return {
    seconds: round.elapsed(now) / 1000,
    calls: round.calls,
    moves: round.moves,
    isCleared: round.isCleared,
  };
}

/** 헛미는 한 수: 내 차가 아닌 차 가운데 하나를 갈 수 있는 아무 칸으로(밀 차가 없으면 undefined) */
export function strayMove(board: Board, random: () => number): Move | undefined {
  const moves: Move[] = [];
  for (const [car, each] of board.cars.entries()) {
    if (car === MINE) continue;
    const reach = reachOf(board, car);
    for (let to = reach.min; to <= reach.max; to += 1) if (to !== each.at) moves.push({ car, to });
  }
  return moves[Math.floor(random() * moves.length)];
}

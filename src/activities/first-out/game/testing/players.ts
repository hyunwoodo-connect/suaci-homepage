// 시계를 보며 한 판을 끝까지 미는 손들. 판정 테스트가 "어떤 손이 얼마나 걸리나"를 이것으로 잰다
import type { Board } from "../board";
import { rollTo } from "../board";
import type { Round, Shove } from "../round";
import { solve } from "../solver";

import type { Hand } from "./hands";
import { greedyHand } from "./hands";

/** 한 판을 민 결과: 걸린 초 · 받은 전화의 수 · 엉덩방아의 수 · 굴린 수 · 다 깼나 */
export interface Played {
  seconds: number;
  calls: number;
  flops: number;
  moves: number;
  isCleared: boolean;
}

/** 손이 포기하는 때(ms) */
const GIVE_UP_MS = 600000;
/** 짚어 준 것을 보고 따라 미는 데 걸리는 시간(ms) */
const FOLLOW_MS = 1200;

/** 지금 판의 풀이에서 다음에 밀 것(없으면 undefined) */
export function nextShove(board: Board): Shove | undefined {
  const move = solve(board)?.[0];
  if (!move) return undefined;
  return { car: move.car, toward: move.to < board.cars[move.car].at ? -1 : 1 };
}

/** 굴러오는 차를 마주 미는 밀기(굴러오는 중이 아니면 undefined) */
export function catchShove(round: Round): Shove | undefined {
  const rolling = round.rolling;
  if (!rolling) return undefined;
  const came = round.board.cars[rolling.car].at - rolling.from;
  return { car: rolling.car, toward: came > 0 ? -1 : 1 };
}

/** 잘하는 손: 한 번 보고(thinkMs) 풀이대로 민다. 굴러오는 차도 붙잡는다 */
export function expert(round: Round, thinkMs: number): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += 50;
    round.tick(now);
    if (round.isTied(now)) continue;
    const shove = catchShove(round) ?? nextShove(round.board);
    if (!shove) continue;
    now += round.rolling ? 300 : thinkMs;
    round.push(shove, now);
  }
  return resultOf(round, now);
}

/** 기다리기만 하는 손: 스스로는 밀지 않고, 다음 밀기를 짚어 줄 때까지 기다렸다가 그대로 따라 민다 */
export function waitAndFollow(round: Round): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += 100;
    round.tick(now);
    const shove = round.hint(now);
    if (!shove) continue;
    now += FOLLOW_MS;
    round.push(shove, now);
  }
  return resultOf(round, now);
}

/** 서툰 손의 버릇: 한 번 미는 데 걸리는 시간(ms, 0.6~1.4배로 들쭉날쭉)과 헛미는 비율(0..1) */
export interface Habit {
  stepMs: number;
  miss: number;
}

/** 4번에 1번 헛미는 서툰 손 · 거의 반을 헛미는 많이 헤매는 손 */
export const CLUMSY: Habit = { stepMs: 2600, miss: 0.25 },
  LOST: Habit = { stepMs: 2600, miss: 0.45 };

/**
 * 스스로 미는 서툰 손: 짚어 주기를 기다리지 않고 제 박자로 민다. 풀이의 다음 것을 밀다가,
 * habit.miss 의 비율로 헛민다(아무 차를 아무 쪽으로 — 막힌 쪽이면 엉덩방아). 굴러오는 차는 못 붙잡는다
 */
export function fumble(round: Round, habit: Habit, random: () => number): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += habit.stepMs * (0.6 + random() * 0.8);
    round.tick(now);
    if (round.isTied(now) || round.rolling) continue;
    const shove = random() < habit.miss ? strayShove(round.board, random) : nextShove(round.board);
    if (shove) round.push(shove, now);
  }
  return resultOf(round, now);
}

/** 보지 않고 마구 미는 손: 몸이 풀리자마자(tapMs 마다 두드린다) 아무 차나 민다 */
export function mash(
  round: Round,
  random: () => number,
  tapMs = 150,
  hand: Hand = greedyHand,
): Played {
  let now = 0;
  while (!round.isCleared && now < GIVE_UP_MS) {
    now += tapMs;
    round.tick(now);
    if (round.isTied(now)) continue;
    const shove = hand(round.board, random);
    round.push(shove, now);
  }
  return resultOf(round, now);
}

/** 헛미는 밀기: 아무 차를 아무 쪽으로. 반은 굴러가는 쪽을 고른다(눈에 빈 데가 보이니까) */
export function strayShove(board: Board, random: () => number): Shove {
  const car = Math.floor(random() * board.cars.length),
    toward = random() < 0.5 ? -1 : 1,
    isStuck = rollTo(board, car, toward) === board.cars[car].at;
  if (isStuck && random() < 0.5) return { car, toward: toward < 0 ? 1 : -1 };
  return { car, toward };
}

function resultOf(round: Round, now: number): Played {
  return {
    seconds: round.elapsed(now) / 1000,
    calls: round.calls,
    flops: round.flops,
    moves: round.moves,
    isCleared: round.isCleared,
  };
}

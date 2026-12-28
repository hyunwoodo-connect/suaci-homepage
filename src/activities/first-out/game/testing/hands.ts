// 생각 없이 미는 손들. 판을 캘 때(이런 손에 잘 풀리는 판을 거른다)와 판정 테스트(이런 손으로는 못 깬다)가 같이 쓴다
import type { Board, Move } from "../board";
import { isOut, MINE, reachOf, slide } from "../board";
import { countPush, NO_PUSHES } from "../pushes";

/** 판을 보지 않고 다음 한 수를 고르는 손 */
export type Hand = (board: Board, random: () => number) => Move;

/** 아무 차나 잡아 한쪽 끝까지 민다 */
export const endsHand: Hand = (board, random) => {
  const car = Math.floor(random() * board.cars.length),
    reach = reachOf(board, car);
  return { car, to: random() < 0.5 ? reach.min : reach.max };
};

/** 내 차가 위로 가지면 내 차부터 올리고, 아니면 아무 차나 끝까지 민다 — 마구 미는 사람이 실제로 하는 짓 */
export const greedyHand: Hand = (board, random) => {
  const reach = reachOf(board, MINE);
  if (reach.min < board.cars[MINE].at) return { car: MINE, to: reach.min };
  return endsHand(board, random);
};

/** 이 손이 밀기 pushes 번 안에 내 차를 빼는 비율(0..1) */
export function rushRate(
  board: Board,
  hand: Hand,
  pushes: number,
  runs: number,
  random: () => number,
): number {
  let wins = 0;
  for (let run = 0; run < runs; run += 1) if (rushes(board, hand, pushes, random)) wins += 1;
  return wins / runs;
}

function rushes(start: Board, hand: Hand, pushes: number, random: () => number): boolean {
  let board = start,
    tally = NO_PUSHES;
  // 헛손질(안 밀리는 쪽으로 민 것)은 밀기로 세지 않으니, 그것까지 넉넉히 돌린다
  for (let tries = 0; tries < pushes * 8 && tally.used < pushes; tries += 1) {
    const move = hand(board, random),
      from = board.cars[move.car].at,
      after = slide(board, move);
    if (after === board) continue;
    tally = countPush(tally, move.car, from, move.to);
    board = after;
    if (isOut(board)) return true;
  }
  return false;
}

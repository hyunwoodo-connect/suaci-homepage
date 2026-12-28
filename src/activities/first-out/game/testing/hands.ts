// 보지 않고 마구 미는 손. 판을 캘 때(이런 손에 금방 풀리는 판을 거른다)와 판정 테스트(이런 손으로는 2분 안에 못 깬다)가 같이 쓴다
import type { Board } from "../board";
import { isOut, MINE, rollTo, slide } from "../board";
import { CALL_MAX_MS, CALL_MORE_MS, CALL_MS, FLOP_MS, FLOPS_TO_CALL, PUSH_MS } from "../rules";

/** 한 번의 밀기: 몇째 차를 어느 쪽으로 */
export interface Shove {
  car: number;
  toward: -1 | 1;
}

/** 판을 보지 않고 다음에 밀 것을 고르는 손 */
export type Hand = (board: Board, random: () => number) => Shove;

/** 아무 차나 아무 쪽으로 민다 */
export const anyHand: Hand = (board, random) => {
  const car = Math.floor(random() * board.cars.length);
  return { car, toward: random() < 0.5 ? -1 : 1 };
};

/** 내 차가 위로 가지면 내 차부터 올리고, 아니면 아무 차나 민다 — 마구 미는 사람이 실제로 하는 짓 */
export const greedyHand: Hand = (board, random) => {
  if (rollTo(board, MINE, -1) < board.cars[MINE].at) return { car: MINE, toward: -1 };
  return anyHand(board, random);
};

/** 이 손이 포기하는 때(초) */
export const MASH_CAP = 300;

/**
 * 마구 미는 손이 이 판 하나를 빼는 데 걸리는 시간(초). 밀면 PUSH_MS, 막힌 쪽이면 엉덩방아 FLOP_MS,
 * 엉덩방아가 이어지면 전화 — round 와 같은 셈이다. MASH_CAP 을 넘기면 그만둔다
 */
export function mashSeconds(start: Board, random: () => number, hand: Hand = greedyHand): number {
  let board = start,
    ms = 0,
    flops = 0,
    calls = 0;
  while (!isOut(board) && ms < MASH_CAP * 1000) {
    const shove = hand(board, random),
      to = rollTo(board, shove.car, shove.toward),
      after = slide(board, { car: shove.car, to });
    if (after !== board) {
      board = after;
      ms += PUSH_MS;
      flops = 0;
      continue;
    }
    ms += FLOP_MS;
    flops += 1;
    if (flops < FLOPS_TO_CALL) continue;
    flops = 0;
    calls += 1;
    const longer = CALL_MS + (calls - 1) * CALL_MORE_MS;
    ms += Math.min(CALL_MAX_MS, longer);
  }
  return ms / 1000;
}

/** 빈 데가 보이는 차만 골라 아무렇게나 민다(엉덩방아는 안 찧는다) — 길은 보지 않고 굴러가는 재미로만 미는 손 */
export const openHand: Hand = (board, random) => {
  const open: Shove[] = [];
  for (const [car, each] of board.cars.entries())
    for (const toward of [-1, 1] as const)
      if (rollTo(board, car, toward) !== each.at) open.push({ car, toward });
  const at = Math.floor(random() * open.length);
  return open[at] ?? { car: MINE, toward: -1 };
};

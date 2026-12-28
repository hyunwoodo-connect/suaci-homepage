import { openBoard, pickBoard, pickBoards, POOL } from "./pool";
import { Round } from "./round";
import { DAYS } from "./rules";

// 판 돌리기: 날마다 판을 골라 한 판(닷새)을 만든다

/** 돌린 한 판과, 거기 나온 판들(글자) — 다음 판이 피한다 */
export interface Dealt {
  round: Round;
  seen: string[];
}

/**
 * 닷새짜리 한 판. avoid 는 바로 앞 판에 나온 것들, isBack 은 깬 적이 있는 사람(월요일이 3수).
 * 금요일에는 길이 뚫린 순간 차 한 대가 굴러온다
 */
export function dealRound(random: () => number, avoid: readonly string[], isBack: boolean): Dealt {
  const seen = pickBoards(random, avoid, isBack),
    boards = seen.map((text) => openBoard(text, random)),
    rollAt = DAYS.length - 1,
    round = new Round(boards, { rollAt });
  return { round, seen };
}

/** 목표 없이 계속 놀 때의 한 판: 수요일부터의 판 가운데 하나(시계 없이) */
export function dealFree(random: () => number, avoid: readonly string[]): Dealt {
  const roll = 2 + random() * (POOL.length - 2),
    day = Math.floor(roll),
    text = pickBoard(POOL[day], random, avoid),
    board = openBoard(text, random),
    round = new Round([board]);
  return { round, seen: [text] };
}

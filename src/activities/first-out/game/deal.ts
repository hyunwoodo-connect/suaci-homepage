import type { Board } from "./board";
import { slide } from "./board";
import { openBoard, pickBoard, pickBoards, POOL } from "./pool";
import { Round } from "./round";
import { FLOORS, REDEAL_HEAD_START } from "./rules";
import { solve } from "./solver";

// 판 돌리기: 층마다 판을 골라 한 판을 만들고, 전화가 오면 그 층에 깔 새 판을 대 준다

/** 돌린 한 판과, 거기 나온 판들(글자) — 다음 판이 피한다 */
export interface Dealt {
  round: Round;
  seen: string[];
}

/**
 * 세 층짜리 한 판. avoid 는 바로 앞 판에 나온 것들, isBack 은 깬 적이 있는 사람(첫 층이 4수).
 * 전화가 와서 다시 깔리는 판도 seen 에 쌓인다 — 같은 판을 두 번 보지 않게.
 * 마지막 층에서는 길이 뚫린 순간 차 한 대가 굴러와 한 번 더 막는다
 */
export function dealRound(random: () => number, avoid: readonly string[], isBack: boolean): Dealt {
  const seen = pickBoards(random, avoid, isBack),
    boards = seen.map((text) => openBoard(text, random));
  const redeal = (floorAt: number, isCareful: boolean) => {
    const text = pickBoard(POOL[floorAt], random, seen);
    seen.push(text);
    const board = openBoard(text, random);
    // 찬찬히 밀다 전화를 받은 손에게는 처음 두 수를 미리 둔 판을 깐다
    return isCareful ? headStart(board, REDEAL_HEAD_START) : board;
  };
  const rollAt = FLOORS.length - 1,
    round = new Round(boards, { redeal, rollAt });
  return { round, seen };
}

/** 풀이의 처음 moves 수를 미리 둔 판 */
export function headStart(board: Board, moves: number): Board {
  const way = solve(board) ?? [];
  return way.slice(0, moves).reduce((now, move) => slide(now, move), board);
}

/** 목표 없이 계속 놀 때의 한 층: 지하 1층의 판 하나(밀기 제한도 시계도 없다) */
export function dealFree(random: () => number, avoid: readonly string[]): Dealt {
  const top = POOL[POOL.length - 1],
    text = pickBoard(top, random, avoid),
    board = openBoard(text, random),
    round = new Round([board], { pushes: [null] });
  return { round, seen: [text] };
}

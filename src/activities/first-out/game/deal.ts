import { openBoard, pickBoard, pickBoards, POOL } from "./pool";
import { Round } from "./round";

// 판 돌리기: 층마다 판을 골라 한 판을 만들고, 전화가 오면 그 층에 깔 새 판을 대 준다

/** 돌린 한 판과, 거기 나온 판들(글자) — 다음 판이 피한다 */
export interface Dealt {
  round: Round;
  seen: string[];
}

/**
 * 세 층짜리 한 판. avoid 는 바로 앞 판에 나온 것들, isBack 은 깬 적이 있는 사람(첫 층이 4수).
 * 전화가 와서 다시 깔리는 판도 seen 에 쌓인다 — 같은 판을 두 번 보지 않게
 */
export function dealRound(random: () => number, avoid: readonly string[], isBack: boolean): Dealt {
  const seen = pickBoards(random, avoid, isBack),
    boards = seen.map((text) => openBoard(text, random));
  const redeal = (floorAt: number) => {
    const text = pickBoard(POOL[floorAt], random, seen);
    seen.push(text);
    return openBoard(text, random);
  };
  const round = new Round(boards, { redeal });
  return { round, seen };
}

/** 목표 없이 계속 놀 때의 한 층: 지하 1층의 판 하나(밀기 제한도 시계도 없다) */
export function dealFree(random: () => number, avoid: readonly string[]): Dealt {
  const top = POOL[POOL.length - 1],
    text = pickBoard(top, random, avoid),
    board = openBoard(text, random),
    round = new Round([board], { pushes: [null] });
  return { round, seen: [text] };
}

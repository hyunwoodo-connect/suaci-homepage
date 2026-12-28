import { describe, expect, it } from "vitest";

import type { Board, Cell, Move } from "./board";
import { occupancy, readBoard, writeBoard } from "./board";
import { openBoard, pickBoards, POOL } from "./pool";
import { Round } from "./round";
import { FIRST_HINT_WAIT_MS, FLOORS, HINT_AGAIN_MS, HINT_WAIT_MS, LEAVE_MS } from "./rules";
import { seeded } from "./testing/mine";

const FINGER = 1;

// 내 차(2열, 4~5행)의 길을 2행의 가로 차가 막았다 — 두 수면 나간다
const EASY = readBoard("y242 x212");
// 길이 뚫린 층
const OPEN = readBoard("y242 x002");

/** 차의 한가운데(칸, 소수) */
function middleOf(board: Board, index: number): Cell {
  const car = board.cars[index],
    half = car.length / 2;
  return car.axis === "x"
    ? { x: car.at + half, y: car.lane + 0.5 }
    : { x: car.lane + 0.5, y: car.at + half };
}

/** 차를 잡아 by 칸만큼 끌고 놓는다 */
function push(round: Round, index: number, by: number, now: number) {
  const from = middleOf(round.board, index),
    car = round.board.cars[index],
    to = car.axis === "x" ? { x: from.x + by, y: from.y } : { x: from.x, y: from.y + by };
  round.grab(FINGER, from, now);
  round.drag(FINGER, to);
  return round.release(FINGER, now);
}

/** 풀이가 짚는 수를 그대로 둔다 */
function play(round: Round, move: Move, now: number) {
  return push(round, move.car, move.to - round.board.cars[move.car].at, now);
}

/** 세 층을 풀이대로 민다. 걸린 수를 돌려준다 */
function solveAll(round: Round): number {
  let now = 1000,
    count = 0;
  while (!round.isCleared && count < 100) {
    now += HINT_WAIT_MS;
    round.tick(now);
    const move = round.hint(now);
    if (!move) continue;
    play(round, move, now);
    count += 1;
  }
  return count;
}

describe("잡고 끌고 놓기", () => {
  it("차를 밀면 가장 가까운 칸에 선다", () => {
    const round = new Round([EASY]);
    expect(push(round, 1, 1.4, 0)).toBe("moved");
    expect(round.board.cars[1].at).toBe(2);
    expect(push(round, 1, 0.3, 0)).toBe("none");
    expect(round.board.cars[1].at).toBe(2);
    expect(round.moves).toBe(1);
  });

  it("차 옆 틈을 눌러도 가까운 차가 잡히고, 빈 데서는 아무것도 안 잡힌다", () => {
    const round = new Round([EASY]);
    expect(round.grab(FINGER, { x: 0.8, y: 2.5 }, 0)).toBe(true);
    expect(round.held?.car).toBe(1);
    round.release(FINGER, 0);
    expect(round.grab(FINGER, { x: 5.5, y: 0.5 }, 0)).toBe(false);
    expect(round.held).toBeNull();
  });

  it("차는 선 방향으로만 간다 — 옆으로 끌어도 줄을 안 바꾼다", () => {
    const round = new Round([EASY]),
      from = middleOf(round.board, 1);
    round.grab(FINGER, from, 0);
    round.drag(FINGER, { x: from.x, y: from.y + 3 });
    expect(round.release(FINGER, 0)).toBe("none");
    expect(round.board.cars[1].lane).toBe(2);
  });
});

describe("시계", () => {
  it("처음 차를 잡은 순간부터 벽시계로 흐른다 — 가만히 둬도 간다", () => {
    const round = new Round([EASY]);
    expect(round.elapsed(5000)).toBe(0);
    round.grab(FINGER, { x: 5.5, y: 0.5 }, 6000);
    expect(round.startedAt).toBeNull();
    round.grab(FINGER, middleOf(round.board, 1), 7000);
    expect(round.startedAt).toBe(7000);
    round.release(FINGER, 7100);
    expect(round.elapsed(60000)).toBe(53000);
  });

  it("마지막 층을 빠져나간 순간 멈춘다", () => {
    const round = new Round([OPEN]);
    round.grab(FINGER, middleOf(round.board, 0), 1000);
    round.drag(FINGER, { x: 2.5, y: 0 });
    expect(round.release(FINGER, 4000)).toBe("cleared");
    expect(round.isCleared).toBe(true);
    expect(round.elapsed(99999)).toBe(3000);
  });
});

describe("층을 빠져나간다", () => {
  it("길이 막힌 내 차는 못 나간다", () => {
    const round = new Round([EASY]);
    expect(push(round, 0, -5, 0)).toBe("moved");
    expect(round.board.cars[0].at).toBe(3);
    expect(round.isLeaving).toBe(false);
  });

  it("길이 뚫리면 조금만 밀어도 출구까지 나간다", () => {
    const round = new Round([OPEN, EASY]);
    expect(push(round, 0, -0.6, 0)).toBe("out");
    expect(round.isLeaving).toBe(true);
  });

  it("뚫린 길에서 뒤로 민 것은 나간 것이 아니다", () => {
    const round = new Round([readBoard("y232 x002"), EASY]);
    expect(push(round, 0, 0.8, 0)).toBe("moved");
    expect(round.isLeaving).toBe(false);
  });

  it("나가는 동안은 손을 듣지 않고, 시간이 지나면 다음 층이 열린다", () => {
    const round = new Round([OPEN, EASY]);
    push(round, 0, -4, 100);
    expect(round.grab(FINGER, { x: 0.5, y: 0.5 }, 200)).toBe(false);
    expect(round.tick(100 + LEAVE_MS - 1)).toBe(false);
    expect(round.floorAt).toBe(0);
    expect(round.tick(100 + LEAVE_MS)).toBe(true);
    expect(round.floorAt).toBe(1);
    expect(round.board).toBe(EASY);
    expect(round.isCleared).toBe(false);
  });

  it("세 층을 풀이대로 밀면 층의 수를 더한 만큼 만에 깬다", () => {
    const random = seeded(11),
      boards = pickBoards(random).map((text) => openBoard(text, random)),
      round = new Round(boards);
    const total = FLOORS.reduce((sum, floor) => sum + floor.moves, 0);
    expect(solveAll(round)).toBe(total);
    expect(round.isCleared).toBe(true);
  });
});

describe("꼼수는 안 통한다", () => {
  it("손이 건너편으로 튀어도 막은 차를 넘지 못한다", () => {
    const round = new Round([EASY]);
    round.grab(FINGER, middleOf(round.board, 0), 0);
    round.drag(FINGER, { x: 2.5, y: -30 });
    expect(round.held?.at).toBe(3);
    expect(round.blocker()).toBe(1);
    expect(round.release(FINGER, 0)).toBe("moved");
    expect(round.board.cars[0].at).toBe(3);
    expect(occupancy(round.board)).not.toBeNull();
  });

  it("벽 밖으로는 못 민다 — 벽이 막는다", () => {
    const round = new Round([EASY]);
    round.grab(FINGER, middleOf(round.board, 1), 0);
    round.drag(FINGER, { x: -40, y: 2.5 });
    expect(round.held?.at).toBe(0);
    expect(round.blocker()).toBe("wall");
    round.drag(FINGER, { x: 40, y: 2.5 });
    expect(round.held?.at).toBe(4);
    round.release(FINGER, 0);
    expect(occupancy(round.board)).not.toBeNull();
  });

  it("내 차가 아닌 차는 출구 줄에 서 있어도 못 나간다", () => {
    // 내 차의 줄(2열) 맨 위를 지나는 가로 차
    const round = new Round([readBoard("y242 x012")]);
    expect(push(round, 1, -9, 0)).toBe("moved");
    expect(round.isLeaving).toBe(false);
  });

  it("두 번째 손가락은 듣지 않는다", () => {
    const round = new Round([readBoard("y242 x212 x002")]);
    round.grab(FINGER, middleOf(round.board, 1), 0);
    expect(round.grab(2, middleOf(round.board, 2), 0)).toBe(false);
    round.drag(2, { x: 5, y: 0.5 });
    expect(round.release(2, 0)).toBe("none");
    expect(round.board.cars[2].at).toBe(0);
    expect(round.held?.car).toBe(1);
  });

  it("가만히 두면 아무 일도 없다", () => {
    const round = new Round([OPEN]);
    for (let now = 0; now < 600000; now += 1000) round.tick(now);
    expect(round.isCleared).toBe(false);
    expect(round.startedAt).toBeNull();
  });

  it("마구 끌어서는 못 깬다 — 1초에 세 번씩 2분을 휘저어도 세 층을 다 빠져나가지 못한다", () => {
    const FLAILS = 360;
    let cleared = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed),
        boards = pickBoards(random).map((text) => openBoard(text, random)),
        round = new Round(boards);
      for (let k = 0; k < FLAILS && !round.isCleared; k += 1) {
        const now = k * 333;
        round.tick(now);
        const index = Math.floor(random() * round.board.cars.length),
          by = (random() - 0.5) * 12;
        push(round, index, by, now);
      }
      if (round.isCleared) cleared += 1;
    }
    expect(cleared).toBe(0);
  });
});

describe("막힌 손에게 다음 한 수를 짚어 준다", () => {
  it("손을 대기 전에는 바로 짚는다(시연)", () => {
    const round = new Round([EASY]);
    expect(round.hint(0)).toEqual({ car: 1, to: 0 });
  });

  it("풀이에 다가서는 동안은 짚지 않고, 한동안 못 다가서면 짚는다", () => {
    const round = new Round([OPEN, readBoard(POOL[1][0])]);
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    expect(round.hint(LEAVE_MS + HINT_WAIT_MS - 1)).toBeNull();
    expect(round.hint(LEAVE_MS + HINT_WAIT_MS)).not.toBeNull();
  });

  it("짚어 준 대로 따라오면 다음 수는 더 빨리 짚고, 스스로 다가서면 다시 오래 기다린다", () => {
    const round = new Round([OPEN, readBoard(POOL[2][0])]);
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    let now = LEAVE_MS + HINT_WAIT_MS;
    const first = round.hint(now);
    expect(first).not.toBeNull();
    if (first) play(round, first, now);
    expect(round.hint(now + HINT_AGAIN_MS - 1)).toBeNull();
    now += HINT_AGAIN_MS;
    const second = round.hint(now);
    expect(second).not.toBeNull();
    // 이번에는 짚어 준 것을 따른 뒤, 다음 수가 나오기 전에 스스로 한 수 더 둔다
    if (second) play(round, second, now);
    expect(round.hint(now + 1)).toBeNull();
    const own = new Round([readBoard(writeBoard(round.board))]).hint(0);
    if (own) play(round, own, now + 1000);
    expect(round.hint(now + 1000 + HINT_AGAIN_MS)).toBeNull();
    expect(round.hint(now + 1000 + HINT_WAIT_MS)).not.toBeNull();
  });

  it("짚어 주기만 기다려도 2분 안에 세 층을 나간다 — 그래도 한 수에 몇 초씩이라 스스로 푸는 손보다 느리다", () => {
    const random = seeded(4),
      boards = pickBoards(random).map((text) => openBoard(text, random)),
      round = new Round(boards);
    // 짚어 준 것을 보고 따라 미는 데 1.5초
    const FOLLOW_MS = 1500;
    let now = 0;
    while (!round.isCleared && now < 300000) {
      now += 100;
      round.tick(now);
      const move = round.hint(now);
      if (!move) continue;
      now += FOLLOW_MS;
      play(round, move, now);
    }
    const seconds = round.elapsed(now) / 1000;
    expect(seconds).toBeLessThan(120);
    expect(seconds).toBeGreaterThan(60);
  });

  it("첫 층은 배우는 층이라 더 빨리 짚는다", () => {
    const round = new Round([EASY]);
    // 풀이와 상관없는 쪽으로 한 번 민다 — 다가서지 못했다
    push(round, 0, -1, 0);
    expect(round.hint(FIRST_HINT_WAIT_MS - 1)).toBeNull();
    expect(round.hint(FIRST_HINT_WAIT_MS)).toEqual({ car: 1, to: 0 });
  });

  it("차를 잡고 있는 동안은 짚지 않는다", () => {
    const round = new Round([EASY]);
    round.grab(FINGER, middleOf(round.board, 1), 0);
    expect(round.hint(HINT_WAIT_MS * 2)).toBeNull();
  });
});

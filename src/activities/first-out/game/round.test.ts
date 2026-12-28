import { describe, expect, it } from "vitest";

import { MINE, occupancy, reachOf, readBoard, writeBoard } from "./board";
import { dealRound, headStart } from "./deal";
import { openBoard, pickBoards, POOL } from "./pool";
import type { RoundOptions } from "./round";
import { Round } from "./round";
import { movesLeft } from "./solver";
import {
  BACK_MOVES,
  CALL_MAX_MS,
  CALL_MORE_MS,
  CALL_MS,
  CAREFUL_MOVE_MS,
  FIRST_HINT_WAIT_MS,
  FLOORS,
  HINT_AGAIN_MS,
  HINT_WAIT_MS,
  LEAVE_MS,
  NUDGE_WAIT_MS,
  REDEAL_HEAD_START,
  ROLL_MS,
  ROLL_SPARE,
} from "./rules";
import type { Hand } from "./testing/hands";
import { endsHand, greedyHand } from "./testing/hands";
import { seeded } from "./testing/mine";
import type { Played } from "./testing/players";
import {
  CLUMSY,
  FINGER,
  fumble,
  LOST,
  middleOf,
  play,
  push,
  waitAndFollow,
} from "./testing/players";

/** 판을 여러 번 끝까지 돌리는 테스트에 주는 시간 — 다른 일로 기계가 바쁠 때도 넉넉하게 */
const SLOW_MS = 60000;

// 내 차(2열, 4~5행)의 길을 2행의 가로 차가 막았다 — 두 수면 나간다
const EASY = readBoard("y242 x212");
// 길이 뚫린 층
const OPEN = readBoard("y242 x002");
// 2행의 차(1번)가 길을 막았고, 3행 왼쪽 끝의 차(2번)는 길이 뚫리면 굴러와 다시 막는다. 5열의 세로 차(3번)는 상관없는 차
const SLOPE = readBoard("y242 x212 x302 y502");

/** 생각 없는 손이 step ms 마다 한 번씩 limit ms 동안 민다. 다 깼으면 true */
function flail(hand: Hand, seed: number, step: number, limit: number): boolean {
  const random = seeded(seed),
    { round } = dealRound(random, [], false);
  for (let now = 0; now <= limit && !round.isCleared; now += step) {
    round.tick(now);
    const move = hand(round.board, random);
    play(round, move, now);
  }
  return round.isCleared;
}

const FOLLOW_SEEDS = [1, 2, 3, 4, 5, 6];
const PACE_SEEDS = Array.from({ length: 24 }, (_, at) => at + 1);
const played = new Map<string, Played>();

/** 씨앗으로 돌린 판을 한 가지 손으로 깬 결과. 풀이 탐색이 무거워 한 번만 돌리고 여러 테스트가 같이 읽는다 */
function playSeed(who: "wait" | "clumsy" | "lost", seed: number, isBack = false): Played {
  const key = `${who}/${seed}/${isBack}`,
    known = played.get(key);
  if (known) return known;
  const { round } = dealRound(seeded(seed), [], isBack),
    hand = seeded(seed + 1000),
    result =
      who === "wait" ? waitAndFollow(round) : fumble(round, who === "lost" ? LOST : CLUMSY, hand);
  played.set(key, result);
  return result;
}

/** 걸린 초의 가운데값 */
function medianOf(runs: readonly Played[]): number {
  const seconds = runs.map((run) => run.seconds).sort((a, b) => a - b);
  return seconds[Math.floor(seconds.length / 2)];
}

/** 2분 안에 깬 판의 비율(0..1) */
function inTwoMinutes(runs: readonly Played[]): number {
  return runs.filter((run) => run.isCleared && run.seconds < 120).length / runs.length;
}

/** 진짜 판에서 생각 없는 손이 step ms 마다 밀다가 받은 첫 전화가 끝난 뒤의 판: 그 층과, 새 판에서 남은 최소 수 */
function afterFirstCall(seed: number, step: number): { floorAt: number; left: number | null } {
  const random = seeded(seed),
    { round } = dealRound(random, [], false);
  let now = 0;
  for (; round.calls === 0 && now < 3600000; now += step) {
    round.tick(now);
    play(round, endsHand(round.board, random), now);
  }
  round.tick(now + CALL_MAX_MS);
  return { floorAt: round.floorAt, left: movesLeft(round.board) };
}

/** 처음 하는 사람의 세 층을 가장 적게 밀 때의 수: 층마다 깔린 판의 수에, 마지막 층에서 굴러온 차를 도로 미는 한 수 */
const TOTAL_MOVES = FLOORS.reduce((sum, floor) => sum + floor.moves, 0) + 1;

/** 찬찬히 민 손으로 치는 때(ms) — 몇 수를 두든 한 수에 CAREFUL_MOVE_MS 를 넘긴다 */
const UNHURRIED = 60000;

/** 길을 뚫으면 차가 굴러오는 한 층짜리 판(밀기 8번) */
function onSlope(): Round {
  return new Round([SLOPE], { pushes: [8], rollAt: 0 });
}

// 길이 뚫린 첫 층 뒤에, 두 수면 나가는 층이 밀기 3번으로 이어진다
const TIGHT = { pushes: [null, 3] };

/** 첫 층을 바로 빠져나가 둘째 층(EASY, 밀기 3번)에 선 판. 둘째 층이 열린 때가 LEAVE_MS */
function onSecondFloor(redeal?: RoundOptions["redeal"]): Round {
  const round = new Round([OPEN, EASY], { ...TIGHT, redeal });
  push(round, 0, -4, 0);
  round.tick(LEAVE_MS);
  return round;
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
    // 굴러오는 차가 없는 판이라(rollAt 을 안 줬다) 깔린 판의 수 그대로다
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

  it(
    "아무 차나 끝까지 미는 손은 1초에 열 번씩 2분을 밀어도 세 층을 못 깬다",
    () => {
      let cleared = 0;
      for (let seed = 1; seed <= 60; seed += 1)
        if (flail(endsHand, seed, 100, 120000)) cleared += 1;
      expect(cleared).toBe(0);
    },
    SLOW_MS,
  );

  it(
    "내 차부터 올리고 아무 차나 끝까지 미는 손도 2분에 세 층을 못 깬다",
    () => {
      let cleared = 0;
      for (let seed = 1; seed <= 60; seed += 1)
        if (flail(greedyHand, seed, 100, 120000)) cleared += 1;
      expect(cleared).toBe(0);
    },
    SLOW_MS,
  );

  it(
    "천천히(1초에 세 번) 마구 밀어도 못 깬다",
    () => {
      let cleared = 0;
      for (let seed = 1; seed <= 60; seed += 1)
        if (flail(endsHand, seed, 333, 120000)) cleared += 1;
      expect(cleared).toBe(0);
    },
    SLOW_MS,
  );
});

describe("밀기를 다 쓰면 전화가 온다", () => {
  it("첫 층은 배우는 층이라 아무리 밀어도 전화가 안 온다", () => {
    const round = new Round([EASY, EASY]);
    expect(round.pushesLeft).toBeNull();
    for (let k = 0; k < 40; k += 1) {
      const by = k % 2 === 0 ? 1 : -1;
      push(round, 1, by, k);
      push(round, 0, by, k);
    }
    expect(round.isCalled).toBe(false);
  });

  it("밀 때마다 남은 밀기가 하나씩 준다", () => {
    const round = onSecondFloor();
    expect(round.pushesLeft).toBe(3);
    push(round, 1, 1, LEAVE_MS);
    expect(round.pushesLeft).toBe(2);
  });

  it("같은 차를 이어서 민 것은 한 번으로 친다", () => {
    const round = onSecondFloor();
    push(round, 1, 1, LEAVE_MS);
    push(round, 1, 1, LEAVE_MS);
    expect(round.pushesLeft).toBe(2);
  });

  it("밀었다가 제자리로 돌려놓으면 안 민 것이다", () => {
    const round = onSecondFloor();
    push(round, 1, 1, LEAVE_MS);
    push(round, 1, -1, LEAVE_MS);
    expect(round.pushesLeft).toBe(3);
  });

  it("다 쓰고도 못 나가면 전화가 오고, 그동안은 손을 듣지 않는다", () => {
    const round = onSecondFloor();
    push(round, 1, 1, LEAVE_MS);
    push(round, 0, -1, LEAVE_MS);
    expect(push(round, 1, -1, LEAVE_MS)).toBe("called");
    expect(round.isCalled).toBe(true);
    expect(round.grab(FINGER, middleOf(round.board, 0), LEAVE_MS + 10)).toBe(false);
  });

  it("전화가 끝나면 그 층이 새 판으로 다시 깔리고 밀기도 다시 찬다 — 층은 그대로다", () => {
    const fresh = readBoard("y242 x202");
    const round = onSecondFloor(() => fresh);
    push(round, 1, 1, LEAVE_MS);
    push(round, 0, -1, LEAVE_MS);
    push(round, 1, -1, LEAVE_MS);
    expect(round.tick(LEAVE_MS + CALL_MS - 1)).toBe(false);
    expect(round.tick(LEAVE_MS + CALL_MS)).toBe(true);
    expect(round.board).toBe(fresh);
    expect(round.floorAt).toBe(1);
    expect(round.pushesLeft).toBe(3);
    expect(round.isCalled).toBe(false);
  });

  it("전화를 받는 동안에도 시계는 간다", () => {
    const round = onSecondFloor();
    push(round, 1, 1, LEAVE_MS);
    push(round, 0, -1, LEAVE_MS);
    push(round, 1, -1, LEAVE_MS);
    round.tick(LEAVE_MS + CALL_MS);
    expect(round.elapsed(LEAVE_MS + CALL_MS)).toBe(LEAVE_MS + CALL_MS);
  });

  it("마지막 밀기로 나가면 전화는 안 온다", () => {
    const round = new Round([OPEN, EASY], { pushes: [null, 2] });
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    push(round, 1, -1, LEAVE_MS);
    expect(round.pushesLeft).toBe(1);
    expect(push(round, 0, -4, LEAVE_MS)).toBe("cleared");
    expect(round.isCalled).toBe(false);
  });

  it("마지막 밀기로 길을 뚫었으면 전화가 안 온다 — 그 길을 도로 막으면 온다", () => {
    // 맨 윗줄에 가로 차가 하나 더 있다(처음에는 길을 안 막는다)
    const board = readBoard("y242 x212 x002"),
      round = new Round([OPEN, board], { pushes: [null, 2] });
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    push(round, 2, 3, LEAVE_MS);
    expect(push(round, 1, -1, LEAVE_MS)).toBe("moved");
    expect(round.pushesLeft).toBe(0);
    expect(round.isCalled).toBe(false);
    expect(push(round, 2, -1, LEAVE_MS)).toBe("called");
  });

  it("전화는 받을 때마다 길어지다가 어느 길이에서 멈춘다", () => {
    const round = onSecondFloor();
    let now = LEAVE_MS;
    const waits: number[] = [];
    for (let call = 0; call < 8; call += 1) {
      push(round, 1, 1, now);
      push(round, 0, -1, now);
      push(round, 1, -1, now);
      const from = now;
      while (!round.tick(now) && now - from < CALL_MAX_MS * 2) now += 100;
      waits.push(now - from);
    }
    expect(waits[0]).toBe(CALL_MS);
    expect(waits[1]).toBe(CALL_MS + CALL_MORE_MS);
    expect(waits[7]).toBe(CALL_MAX_MS);
  });

  it("진짜 판에서는 전화 뒤에 같은 층의 다른 판이 깔린다", () => {
    const random = seeded(8),
      { round, seen } = dealRound(random, [], false),
      before = seen.length;
    let now = 0;
    for (; !round.isCalled && now < 60000; now += 100) {
      round.tick(now);
      const move = endsHand(round.board, random);
      play(round, move, now);
    }
    expect(round.isCalled).toBe(true);
    expect(seen).toHaveLength(before + 1);
    expect(POOL[round.floorAt]).toContain(seen[before]);
    expect(seen.slice(0, before)).not.toContain(seen[before]);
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

  it("짚어 준 대로 따라오면 다음 수는 조금 일찍 짚고, 스스로 다가서면 다시 오래 기다린다", () => {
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

  it(
    "짚어 준 대로만 미는 손은 가장 적은 수로 가니 전화를 받지 않는다",
    () => {
      for (const seed of FOLLOW_SEEDS) {
        const { calls, moves } = playSeed("wait", seed);
        expect(calls, `씨앗 ${seed}`).toBe(0);
        expect(moves, `씨앗 ${seed}`).toBe(TOTAL_MOVES);
      }
    },
    SLOW_MS,
  );

  it(
    "깬 적이 있는 사람은 첫 층이 한 수 더 깊다",
    () => {
      const { moves } = playSeed("wait", 1, true);
      expect(moves).toBe(TOTAL_MOVES - FLOORS[0].moves + BACK_MOVES);
    },
    SLOW_MS,
  );

  it("짚어 준 수를 그대로 둔 것은 밀기로 세지 않는다 — 시킨 대로 밀었는데 전화가 오지는 않는다", () => {
    const round = onSecondFloor();
    // 길을 못 뚫는 쪽으로 두 번 밀어 밀기를 한 번만 남긴다
    push(round, 1, 1, LEAVE_MS);
    push(round, 0, -1, LEAVE_MS);
    expect(round.pushesLeft).toBe(1);
    const now = LEAVE_MS + HINT_WAIT_MS,
      move = round.hint(now);
    expect(move).not.toBeNull();
    if (move) expect(play(round, move, now)).toBe("moved");
    expect(round.pushesLeft).toBe(1);
    expect(round.isCalled).toBe(false);
  });

  it("짚어 주기 전에 같은 수를 스스로 뒀으면 밀기로 센다", () => {
    const round = onSecondFloor();
    push(round, 1, -1, LEAVE_MS);
    expect(round.pushesLeft).toBe(2);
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

describe("막힌 손에게 먼저 밀 차만 알려 준다", () => {
  it("2·3층에서 한동안 못 다가서면, 다음 수를 짚기 전에 먼저 밀 차만 알려 준다", () => {
    const round = new Round([OPEN, readBoard(POOL[1][0])]);
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    expect(round.nudge(LEAVE_MS + NUDGE_WAIT_MS - 1)).toBeNull();
    const car = round.nudge(LEAVE_MS + NUDGE_WAIT_MS);
    expect(car).not.toBeNull();
    expect(round.hint(LEAVE_MS + NUDGE_WAIT_MS)).toBeNull();
    expect(round.hint(LEAVE_MS + HINT_WAIT_MS)?.car).toBe(car);
  });

  it("다음 수를 짚어 주기 시작하면 차만 알려 주는 것은 그친다", () => {
    const round = new Round([OPEN, readBoard(POOL[1][0])]);
    push(round, 0, -4, 0);
    round.tick(LEAVE_MS);
    expect(round.nudge(LEAVE_MS + HINT_WAIT_MS)).toBeNull();
  });

  it("첫 층과, 손을 대기 전에는 알려 주지 않는다(짚어 주기가 먼저다)", () => {
    const round = new Round([EASY]);
    expect(round.nudge(0)).toBeNull();
    push(round, 0, -1, 0);
    expect(round.nudge(NUDGE_WAIT_MS)).toBeNull();
  });
});

describe("전화 뒤에 다시 깔리는 판", () => {
  it("찬찬히 밀다가 받은 전화인지를 새 판을 대는 쪽에 알린다", () => {
    const told: boolean[] = [];
    const redeal = (_floorAt: number, isCareful: boolean) => {
      told.push(isCareful);
      return EASY;
    };
    const slow = onSecondFloor(redeal),
      late = LEAVE_MS + 3 * CAREFUL_MOVE_MS;
    push(slow, 1, 1, late);
    push(slow, 0, -1, late);
    push(slow, 1, -1, late);
    const fast = onSecondFloor(redeal),
      soon = late - 1;
    push(fast, 1, 1, soon);
    push(fast, 0, -1, soon);
    push(fast, 1, -1, soon);
    expect(told).toEqual([true, false]);
  });

  it("풀이의 처음 몇 수를 미리 둔 판은 그만큼 덜 남는다", () => {
    const board = readBoard(POOL[1][0]);
    expect(movesLeft(headStart(board, REDEAL_HEAD_START))).toBe(
      FLOORS[1].moves - REDEAL_HEAD_START,
    );
  });

  it(
    "진짜 판에서 찬찬히 민 손은 두 수 적은 판을, 마구 민 손은 온전한 판을 받는다",
    () => {
      for (const seed of [1, 2, 3]) {
        const careful = afterFirstCall(seed, CAREFUL_MOVE_MS * 2),
          rushed = afterFirstCall(seed, 100);
        expect(careful.left, `씨앗 ${seed}`).toBe(
          FLOORS[careful.floorAt].moves - REDEAL_HEAD_START,
        );
        expect(rushed.left, `씨앗 ${seed}`).toBe(FLOORS[rushed.floorAt].moves);
      }
    },
    SLOW_MS,
  );
});

describe("짚어 주기는 정답지가 아니다", () => {
  it("2·1층에서 다음 한 수는 먼저 밀 차를 알려 준 뒤로도 한참 지나야 짚는다", () => {
    expect(HINT_WAIT_MS).toBeGreaterThanOrEqual(20000);
    expect(HINT_AGAIN_MS).toBeGreaterThanOrEqual(HINT_WAIT_MS / 2);
    expect(NUDGE_WAIT_MS).toBeLessThan(HINT_WAIT_MS / 4);
  });

  it(
    "짚어 주기만 기다리는 손은 4번에 1번 헛미는 서툰 손보다 확실히 느리다(곱절 넘게)",
    () => {
      const clumsy = medianOf(PACE_SEEDS.map((seed) => playSeed("clumsy", seed)));
      for (const seed of FOLLOW_SEEDS) {
        const { seconds, isCleared } = playSeed("wait", seed);
        expect(isCleared, `씨앗 ${seed}`).toBe(true);
        expect(seconds, `씨앗 ${seed}`).toBeGreaterThan(clumsy * 2);
        expect(seconds, `씨앗 ${seed}`).toBeGreaterThan(180);
      }
    },
    SLOW_MS,
  );
});

describe("서툰 손도 2분 안에 깬다", () => {
  it(
    "4번에 1번 헛미는 손: 가운데값이 100초 안이고, 열에 아홉은 2분 안",
    () => {
      const runs = PACE_SEEDS.map((seed) => playSeed("clumsy", seed));
      expect(medianOf(runs)).toBeLessThan(100);
      expect(inTwoMinutes(runs)).toBeGreaterThanOrEqual(0.9);
    },
    SLOW_MS,
  );

  it(
    "거의 반을 헛미는 많이 헤매는 손: 가운데값은 2분 안, 열에 아홉은 3분 안",
    () => {
      const runs = PACE_SEEDS.map((seed) => playSeed("lost", seed)),
        inThree = runs.filter((run) => run.isCleared && run.seconds < 180).length / runs.length;
      expect(medianOf(runs)).toBeLessThan(120);
      expect(inThree).toBeGreaterThanOrEqual(0.9);
    },
    SLOW_MS,
  );
});

describe("마지막 층에서는 길이 뚫린 순간 차가 굴러와 다시 막는다", () => {
  it("길을 뚫으면 사이드 풀린 차가 굴러와 내 차의 줄을 막는다", () => {
    const round = onSlope();
    expect(push(round, 1, 2, 0)).toBe("rolled");
    expect(round.rolling).toEqual({ car: 2, from: 0 });
    expect(round.board.cars[2].at).toBe(2);
    expect(reachOf(round.board, MINE).min).toBeGreaterThan(0);
  });

  it("굴러오는 동안은 손을 듣지 않고 짚어 주지도 않는다 — 다 굴러오면 다시 듣는다", () => {
    const round = onSlope();
    push(round, 1, 2, 0);
    expect(round.rolled(ROLL_MS / 2)).toBe(0.5);
    expect(round.grab(FINGER, middleOf(round.board, 2), ROLL_MS - 1)).toBe(false);
    expect(round.hint(ROLL_MS - 1)).toBeNull();
    expect(round.tick(ROLL_MS)).toBe(false);
    expect(round.rolling).toBeNull();
    expect(round.grab(FINGER, middleOf(round.board, 2), ROLL_MS)).toBe(true);
  });

  it("굴러온 차를 도로 밀면 길이 뚫리고(또 굴러오지는 않는다), 내 차가 나간다", () => {
    const round = onSlope();
    push(round, 1, 2, 0);
    round.tick(ROLL_MS);
    expect(push(round, 2, -2, ROLL_MS)).toBe("moved");
    expect(push(round, 0, -4, ROLL_MS)).toBe("cleared");
  });

  it("찬찬히 밀어 온 손에게는 굴러온 뒤에 도로 밀고 나갈 밀기를 남겨 준다", () => {
    const round = onSlope();
    // 길을 막은 차와 상관없는 차를 번갈아 밀어 밀기를 네 번 쓴다 — 넷째에 길이 뚫린다
    push(round, 3, 2, 0);
    push(round, 1, 1, 0);
    push(round, 3, -2, 0);
    expect(round.pushesLeft).toBe(5);
    push(round, 1, 1, UNHURRIED);
    expect(round.pushesLeft).toBe(ROLL_SPARE);
  });

  it("마구 밀어 온 손에게는 더 주지 않는다", () => {
    const round = onSlope();
    push(round, 3, 2, 0);
    push(round, 1, 1, 0);
    push(round, 3, -2, 0);
    push(round, 1, 1, 100);
    expect(round.pushesLeft).toBe(4);
  });

  it("밀기가 넉넉히 남았으면 더 주지 않는다", () => {
    const round = new Round([SLOPE], { pushes: [12], rollAt: 0 });
    push(round, 1, 2, UNHURRIED);
    expect(round.pushesLeft).toBe(11);
  });

  it("마지막 밀기로 길을 뚫었어도 전화 대신 차가 굴러온다", () => {
    const round = new Round([SLOPE], { pushes: [1], rollAt: 0 });
    expect(push(round, 1, 2, 0)).toBe("rolled");
    expect(round.isCalled).toBe(false);
  });

  it("굴러온 뒤에 밀기를 다 쓰면 전화가 온다", () => {
    const round = new Round([SLOPE], { pushes: [1], rollAt: 0 });
    push(round, 1, 2, 0);
    round.tick(ROLL_MS);
    expect(push(round, 3, 2, ROLL_MS)).toBe("called");
  });

  it("굴러오는 층이 아니면 길을 뚫어도 아무 일 없다", () => {
    const round = new Round([SLOPE]);
    expect(push(round, 1, 2, 0)).toBe("moved");
  });

  it(
    "진짜 판에서는 지하 1층에서만, 한 판에 한 번 굴러온다 — 풀이대로 가는 손은 그 뒤 두 수에 나간다",
    () => {
      for (const seed of FOLLOW_SEEDS) {
        const { round } = dealRound(seeded(seed), [], false),
          rolls: number[] = [];
        let now = 0;
        while (!round.isCleared && now < 600000) {
          now += HINT_WAIT_MS;
          round.tick(now);
          const move = round.hint(now);
          if (move && play(round, move, now) === "rolled") rolls.push(round.floorAt);
        }
        expect(rolls, `씨앗 ${seed}`).toEqual([FLOORS.length - 1]);
        expect(round.moves, `씨앗 ${seed}`).toBe(TOTAL_MOVES);
      }
    },
    SLOW_MS,
  );
});

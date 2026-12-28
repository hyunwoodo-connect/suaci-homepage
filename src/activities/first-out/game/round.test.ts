import { describe, expect, it } from "vitest";

import { MINE, readBoard } from "./board";
import { dealFree, dealRound } from "./deal";
import { blockerOf, carNear, Round } from "./round";
import {
  CALL_MS,
  DAYS,
  FIRST_HINT_WAIT_MS,
  FLOP_MS,
  FLOPS_TO_CALL,
  HINT_WAIT_MS,
  LEAVE_MS,
  NUDGE_WAIT_MS,
  PUSH_MS,
  ROLL_MS,
} from "./rules";
import { anyHand, greedyHand, openHand } from "./testing/hands";
import { seeded } from "./testing/mine";
import type { Played } from "./testing/players";
import { CLUMSY, expert, fumble, LOST, mash, waitAndFollow } from "./testing/players";

/** 한 판을 여러 번 끝까지 도는 테스트에 주는 시간 */
const SLOW_MS = 120000;

// 내 차(2열, 4~5행) 앞 3행을 버스가 막고 있다 — 오른쪽으로 밀면 벽까지 굴러가 길이 난다
const BLOCKED = readBoard("y242 x313"),
  // 길이 뚫려 있다
  OPEN = readBoard("y242 x302"),
  // 3행의 차는 오른쪽이 기둥에 막혀 있다
  PINNED = readBoard("y242 x112 p31");

const UP = { car: MINE, toward: -1 } as const,
  RIGHT = { car: 1, toward: 1 } as const,
  LEFT = { car: 1, toward: -1 } as const;

/** 여러 판을 돌린 결과 */
function playMany(
  runs: number,
  isBack: boolean,
  play: (round: Round, random: () => number) => Played,
) {
  const results: Played[] = [];
  for (let run = 0; run < runs; run += 1) {
    const random = seeded(500 + run),
      { round } = dealRound(random, [], isBack);
    results.push(play(round, random));
  }
  const inTwo = results.filter((each) => each.isCleared && each.seconds <= 120).length,
    seconds = results.map((each) => (each.isCleared ? each.seconds : Infinity));
  seconds.sort((a, b) => a - b);
  return {
    rate: inTwo / runs,
    median: seconds[Math.floor(runs / 2)],
    fastest: seconds[0],
    results,
  };
}

describe("차를 민다", () => {
  it("민 차는 막히는 데까지 굴러간다", () => {
    const round = new Round([BLOCKED]);
    expect(round.push(RIGHT, 0)).toBe("moved");
    expect(round.board.cars[1].at).toBe(3);
    expect(round.moves).toBe(1);
  });

  it("첫 밀기에 시계가 켜진다 — 엉덩방아여도", () => {
    const round = new Round([PINNED]);
    expect(round.elapsed(500)).toBe(0);
    round.push({ car: MINE, toward: 1 }, 1000);
    expect(round.elapsed(3000)).toBe(2000);
  });

  it("밀고 나면 몸이 잠깐 묶인다 — 그동안의 손짓은 듣지 않는다", () => {
    const round = new Round([BLOCKED]);
    round.push(RIGHT, 0);
    expect(round.isTied(PUSH_MS - 1)).toBe(true);
    expect(round.push(LEFT, PUSH_MS - 1)).toBe("busy");
    expect(round.board.cars[1].at).toBe(3);
    expect(round.push(LEFT, PUSH_MS)).toBe("moved");
    expect(round.board.cars[1].at).toBe(0);
  });

  it("없는 차는 밀리지 않는다", () => {
    const round = new Round([BLOCKED]);
    expect(round.push({ car: 9, toward: 1 }, 0)).toBe("busy");
    expect(round.startedAt).toBeNull();
  });

  it("길이 뚫린 내 차를 위로 밀면 그날을 빠져나간다", () => {
    const round = new Round([OPEN, BLOCKED]);
    expect(round.push(UP, 0)).toBe("out");
    expect(round.isLeaving).toBe(true);
    expect(round.push(RIGHT, 100)).toBe("busy");
    expect(round.tick(LEAVE_MS - 1)).toBe(false);
    expect(round.tick(LEAVE_MS)).toBe(true);
    expect(round.dayAt).toBe(1);
    expect(round.board).toBe(BLOCKED);
  });

  it("마지막 날을 빠져나가면 깬다 — 시계가 멈춘다", () => {
    const round = new Round([OPEN]);
    expect(round.push(UP, 1000)).toBe("cleared");
    expect(round.isCleared).toBe(true);
    expect(round.elapsed(99999)).toBe(0);
    expect(round.push(UP, 99999)).toBe("busy");
  });

  it("막힌 내 차는 갈 수 있는 데까지만 간다", () => {
    const round = new Round([readBoard("y242 x112")]);
    expect(round.push(UP, 0)).toBe("moved");
    expect(round.board.cars[MINE].at).toBe(2);
  });
});

describe("엉덩방아와 전화", () => {
  it("막힌 쪽으로 밀면 엉덩방아 — 차는 그대로고 몸이 더 오래 묶인다", () => {
    const round = new Round([PINNED]);
    expect(round.push(UP, 0)).toBe("moved");
    expect(round.push(UP, PUSH_MS)).toBe("flop");
    expect(round.flops).toBe(1);
    expect(round.moves).toBe(1);
    expect(round.isTied(PUSH_MS + FLOP_MS - 1)).toBe(true);
    expect(round.isTied(PUSH_MS + FLOP_MS)).toBe(false);
  });

  it("엉덩방아를 연달아 찧으면 전화가 온다 — 받는 동안 손을 듣지 않고, 판은 그대로다", () => {
    const round = new Round([PINNED]);
    let now = 0;
    for (let k = 1; k < FLOPS_TO_CALL; k += 1) {
      expect(round.push({ car: MINE, toward: 1 }, now)).toBe("flop");
      now += FLOP_MS;
    }
    expect(round.push({ car: MINE, toward: 1 }, now)).toBe("called");
    expect(round.calls).toBe(1);
    const rings = now + FLOP_MS;
    round.tick(rings + CALL_MS - 1);
    expect(round.push(UP, rings + CALL_MS - 1)).toBe("busy");
    round.tick(rings + CALL_MS);
    expect(round.isCalled).toBe(false);
    expect(round.board).toBe(PINNED);
    expect(round.push(UP, rings + CALL_MS)).toBe("moved");
  });

  it("사이에 차를 한 번이라도 굴리면 엉덩방아를 처음부터 센다", () => {
    const round = new Round([PINNED]);
    let now = 0;
    for (let k = 0; k < FLOPS_TO_CALL * 3; k += 1) {
      expect(round.push({ car: MINE, toward: 1 }, now)).toBe("flop");
      now += FLOP_MS;
      // 3행의 차를 왼쪽·오른쪽으로 번갈아 굴린다
      const toward = k % 2 === 0 ? -1 : 1;
      expect(round.push({ car: 1, toward }, now)).toBe("moved");
      now += PUSH_MS;
    }
    expect(round.calls).toBe(0);
  });

  it("전화는 받을 때마다 길어진다", () => {
    const round = new Round([PINNED]);
    let now = 0;
    const lengths: number[] = [];
    for (let call = 0; call < 3; call += 1) {
      while (round.push({ car: MINE, toward: 1 }, now) !== "called") now += FLOP_MS;
      const rings = now + FLOP_MS;
      now = rings;
      while (round.isCalled) {
        now += 100;
        round.tick(now);
      }
      lengths.push(now - rings);
    }
    expect(lengths[1]).toBeGreaterThan(lengths[0]);
    expect(lengths[2]).toBeGreaterThan(lengths[1]);
  });
});

describe("차 고르기와 막은 것", () => {
  it("차 위를 누르면 그 차, 틈을 눌러도 가까운 차가 잡힌다", () => {
    expect(carNear(BLOCKED, { x: 2.5, y: 4.5 })).toBe(MINE);
    expect(carNear(BLOCKED, { x: 1.5, y: 3.5 })).toBe(1);
    expect(carNear(BLOCKED, { x: 0.8, y: 3.5 })).toBe(1);
    expect(carNear(BLOCKED, { x: 4.5, y: 0.5 })).toBeNull();
  });

  it("막은 것이 차면 그 차, 벽이나 기둥이면 벽", () => {
    expect(blockerOf(BLOCKED, UP)).toBe(1);
    expect(blockerOf(BLOCKED, { car: MINE, toward: 1 })).toBe("wall");
    expect(blockerOf(PINNED, { car: 1, toward: 1 })).toBe("wall");
    expect(blockerOf(BLOCKED, RIGHT)).toBeNull();
  });
});

describe("굴러오는 차", () => {
  // 3행의 차를 오른쪽으로 치우면 길이 나고, 그 순간 1행 왼쪽 끝의 차가 굴러와 다시 막는다
  const FRIDAY = readBoard("y242 x322 x102");
  const CLEAR = { car: 1, toward: 1 } as const;

  it("굴러오는 날에 길이 뚫리면 차 한 대가 굴러온다", () => {
    const round = new Round([FRIDAY], { rollAt: 0 });
    expect(round.push(CLEAR, 0)).toBe("rolled");
    expect(round.rolling?.car).toBe(2);
    expect(round.rolled(ROLL_MS / 2)).toBeCloseTo(0.5);
    round.tick(ROLL_MS);
    expect(round.rolling).toBeNull();
    // 다 굴러와 막았다 — 내 차는 1행 앞에서 선다
    expect(round.push(UP, ROLL_MS)).toBe("moved");
    expect(round.board.cars[MINE].at).toBe(2);
  });

  it("굴러오는 동안 그 차를 마주 밀면 붙잡는다 — 제자리로 돌아가고 길은 뚫린 채다", () => {
    const round = new Round([FRIDAY], { rollAt: 0 });
    round.push(CLEAR, 0);
    expect(round.push({ car: 2, toward: 1 }, PUSH_MS)).toBe("busy");
    expect(round.push(UP, PUSH_MS)).toBe("busy");
    expect(round.push({ car: 2, toward: -1 }, PUSH_MS)).toBe("caught");
    expect(round.rolling).toBeNull();
    expect(round.board.cars[2].at).toBe(0);
    expect(round.push(UP, PUSH_MS * 2)).toBe("cleared");
  });

  it("못 붙잡았으면 도로 밀고 나간다 — 한 판에 한 번만 굴러온다", () => {
    const round = new Round([FRIDAY], { rollAt: 0 });
    round.push(CLEAR, 0);
    round.tick(ROLL_MS);
    expect(round.push({ car: 2, toward: -1 }, ROLL_MS)).toBe("moved");
    expect(round.push(UP, ROLL_MS + PUSH_MS)).toBe("cleared");
  });

  it("굴러오는 날이 아니면 아무 일도 없다", () => {
    const round = new Round([FRIDAY]);
    expect(round.push(CLEAR, 0)).toBe("moved");
  });
});

describe("짚어 주기", () => {
  it("월요일은 손을 대기 전부터 다음 밀기를 짚어 준다", () => {
    const round = new Round([BLOCKED]);
    expect(round.hint(0)).toEqual(RIGHT);
  });

  it("스스로 다가서고 있으면 짚지 않는다 — 한동안 못 다가서야 짚는다", () => {
    const round = new Round([OPEN, BLOCKED]);
    round.push(UP, 0);
    round.tick(LEAVE_MS);
    expect(round.hint(LEAVE_MS + HINT_WAIT_MS - 1)).toBeNull();
    expect(round.hint(LEAVE_MS + HINT_WAIT_MS)).toEqual(RIGHT);
  });

  it("그 전에, 먼저 밀 차만 들썩인다(어느 쪽인지는 말하지 않는다)", () => {
    const round = new Round([OPEN, BLOCKED]);
    round.push(UP, 0);
    round.tick(LEAVE_MS);
    expect(round.nudge(LEAVE_MS + NUDGE_WAIT_MS - 1)).toBeNull();
    expect(round.nudge(LEAVE_MS + NUDGE_WAIT_MS)).toBe(1);
    expect(round.nudge(LEAVE_MS + HINT_WAIT_MS)).toBeNull();
  });

  it("몸이 묶여 있는 동안은 짚지 않는다", () => {
    const round = new Round([PINNED]);
    round.push({ car: MINE, toward: 1 }, 0);
    expect(round.hint(FLOP_MS - 1)).toBeNull();
    expect(round.hint(FLOP_MS + FIRST_HINT_WAIT_MS)).not.toBeNull();
  });
});

describe("판 돌리기", () => {
  it("닷새짜리 한 판 — 금요일에만 차가 굴러온다", () => {
    const { round, seen } = dealRound(seeded(3), [], false);
    expect(seen).toHaveLength(DAYS.length);
    const played = expert(round, 1000);
    expect(played.isCleared).toBe(true);
  });

  it("계속 놀 때는 한 판씩, 시계 없이 깬다", () => {
    const { round } = dealFree(seeded(4), []);
    expect(round.nextBoard).toBeNull();
  });
});

describe("어떤 손이 얼마나 걸리나", () => {
  it(
    "잘하는 손은 한 판을 30~60초에 깬다",
    () => {
      const quick = playMany(60, false, (round) => expert(round, 900)),
        steady = playMany(60, true, (round) => expert(round, 1800));
      expect(quick.rate).toBe(1);
      expect(quick.median).toBeGreaterThan(28);
      expect(steady.median).toBeLessThan(60);
    },
    SLOW_MS,
  );

  it(
    "서툰 손(넷에 하나를 헛미는)도 늘 2분 안에 깬다",
    () => {
      const played = playMany(200, false, (round, random) => fumble(round, CLUMSY, random));
      expect(played.rate).toBe(1);
      expect(played.median).toBeLessThan(80);
    },
    SLOW_MS,
  );

  it(
    "많이 헤매는 손(거의 반을 헛미는)도 열에 아홉은 2분 안에 깬다",
    () => {
      const played = playMany(200, false, (round, random) => fumble(round, LOST, random));
      expect(played.rate).toBeGreaterThan(0.85);
    },
    SLOW_MS,
  );

  it(
    "기다리기만 하는 손은 서툰 손보다 훨씬 느리다 — 2분 안에 못 깬다",
    () => {
      const waiting = playMany(30, false, (round) => waitAndFollow(round)),
        clumsy = playMany(60, false, (round, random) => fumble(round, CLUMSY, random));
      expect(waiting.rate).toBe(0);
      expect(waiting.median).toBeGreaterThan(clumsy.median * 1.5);
    },
    SLOW_MS,
  );

  it(
    "보지 않고 마구 미는 손은 2분 안에 못 깬다 — 엉덩방아와 전화로 시간을 다 쓴다",
    () => {
      const greedy = playMany(300, false, (round, random) => mash(round, random, 150, greedyHand)),
        any = playMany(300, false, (round, random) => mash(round, random, 150, anyHand));
      expect(greedy.rate).toBeLessThan(0.02);
      expect(any.rate).toBeLessThan(0.02);
      const calls = greedy.results.reduce((sum, each) => sum + each.calls, 0);
      expect(calls / greedy.results.length).toBeGreaterThan(5);
    },
    SLOW_MS,
  );

  it(
    "빈 데로만 골라 쉬지 않고 미는 손(엉덩방아 없이, 길은 안 보고)도 열에 아홉은 2분 안에 못 깬다",
    () => {
      const played = playMany(300, false, (round, random) => mash(round, random, 150, openHand));
      expect(played.rate).toBeLessThan(0.1);
    },
    SLOW_MS,
  );
});

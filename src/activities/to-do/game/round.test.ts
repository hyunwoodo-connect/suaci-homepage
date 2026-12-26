import { describe, expect, it } from "vitest";

import type { Note } from "./board";
import type { Round, RoundEvent } from "./round";
import {
  freeRound,
  launch,
  movePaddle,
  notesLeft,
  notesOnWall,
  paddleWidth,
  speedAt,
  startRound,
  stepRound,
} from "./round";
import {
  BALL_RADIUS,
  COLS,
  EASY_SECONDS,
  GOAL,
  HALF_WIDTH,
  LAST_BATCH_AT,
  MAX_BALLS,
  PADDLE_WIDTH,
  PADDLE_Y,
  REDO,
  START_NOTES,
  WIDE_WIDTH,
} from "./rules";
import { CASUAL, CLUMSY, MACHINE, SKILLED, play } from "./testing/player";

const FRAME = 1 / 60;

/** 벽을 비우고 원하는 포스트잇만 붙인다 */
function wallOf(round: Round, notes: Partial<Note>[]) {
  round.cells.fill(null);
  notes.forEach((given, i) => {
    const note: Note = { id: 900 + i, col: 0, row: 0, kind: "plain", hp: 1, ...given };
    round.cells[note.row * COLS + note.col] = note;
  });
}

/** 공 하나를 원하는 자리에서 원하는 쪽으로 */
function shoot(round: Round, x: number, y: number, vx: number, vy: number) {
  launch(round);
  const [ball] = round.balls;
  Object.assign(ball, { x, y, vx, vy });
  round.balls.length = 1;
  return ball;
}

/** seconds 동안 돌리며 일어난 일을 모은다 */
function run(round: Round, seconds: number): RoundEvent[] {
  const seen: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += FRAME) seen.push(...stepRound(round, FRAME));
  return seen;
}

/** 한 장만 남기고 다 뗀 판 */
function nearlyDone(): Round {
  const round = startRound(5);
  round.pending = 0;
  round.torn = GOAL - 1;
  wallOf(round, [{ col: 4, row: 0 }]);
  return round;
}

describe("to-do round", () => {
  it("새 판 → 벽에 36장, 남은 것은 72장, 공은 쿠션 위에서 기다린다", () => {
    const round = startRound(1);
    expect(notesOnWall(round)).toBe(START_NOTES);
    expect(notesLeft(round)).toBe(GOAL);
    expect(round.balls).toHaveLength(1);
    expect(round.balls[0].isHeld).toBe(true);
  });

  it("쏘기 전 → 시간이 흐르지 않고 공은 쿠션을 따라다닌다", () => {
    const round = startRound(1);
    movePaddle(round, 0.7);
    stepRound(round, 1);
    expect(round.time).toBe(0);
    expect(round.balls[0].x).toBeCloseTo(0.7);
  });

  it("쏜다 → 공이 위로 나간다", () => {
    const round = startRound(1);
    launch(round);
    expect(round.balls[0].isHeld).toBe(false);
    expect(round.balls[0].vy).toBeGreaterThan(0);
  });

  it("공이 포스트잇에 맞는다 → 한 장 떨어지고 남은 수가 준다", () => {
    const round = startRound(1);
    wallOf(round, [{ col: 4, row: 0 }]);
    shoot(round, 0.22, 3.5, 0, 5);
    const seen = run(round, 0.3);
    expect(seen.filter((e) => e.type === "tear")).toHaveLength(1);
    expect(notesLeft(round)).toBe(GOAL - 1);
  });

  it("급한 일 → 한 번 맞으면 윗장만, 두 번 맞아야 떨어진다", () => {
    const round = startRound(1);
    wallOf(round, [{ col: 4, row: 0, kind: "urgent", hp: 2 }]);
    shoot(round, 0.22, 3.5, 0, 5);
    const first = run(round, 0.2);
    expect(first.some((e) => e.type === "dent")).toBe(true);
    expect(notesLeft(round)).toBe(GOAL);
    shoot(round, 0.22, 3.5, 0, 5);
    run(round, 0.2);
    expect(notesLeft(round)).toBe(GOAL - 1);
  });

  it("공 셋 포스트잇 → 공이 셋이 된다(많아도 정해진 수까지)", () => {
    const round = startRound(1);
    wallOf(round, [
      { col: 4, row: 0, kind: "multi" },
      { col: 4, row: 2, kind: "multi" },
      { col: 4, row: 4, kind: "multi" },
    ]);
    shoot(round, 0.22, 3.5, 0, 5);
    run(round, 0.15);
    expect(round.balls).toHaveLength(3);
    for (const row of [0, 2, 4]) {
      const note: Note = { id: 950 + row, col: 1, row, kind: "multi", hp: 1 };
      round.cells[row * COLS + 1] = note;
    }
    run(round, 4);
    expect(round.balls.length).toBeLessThanOrEqual(MAX_BALLS);
  });

  it("넓게 포스트잇 → 쿠션이 넓어졌다가 돌아온다", () => {
    const round = startRound(1);
    wallOf(round, [{ col: 4, row: 0, kind: "wide" }]);
    shoot(round, 0.22, 3.5, 0, 5);
    round.wideLeft = 0;
    run(round, 0.2);
    expect(paddleWidth(round)).toBe(WIDE_WIDTH);
    round.wideLeft = 0.01;
    const seen = run(round, 0.1);
    expect(seen.some((e) => e.type === "narrow")).toBe(true);
    expect(paddleWidth(round)).toBe(PADDLE_WIDTH);
  });

  it("우수수 포스트잇 → 둘레의 것도 같이 떨어진다", () => {
    const round = startRound(1);
    wallOf(round, [
      { col: 4, row: 0, kind: "burst" },
      { col: 3, row: 0 },
      { col: 5, row: 1 },
      { col: 4, row: 1, kind: "urgent", hp: 2 },
      { col: 7, row: 3 },
    ]);
    shoot(round, 0.22, 3.5, 0, 5);
    const seen = run(round, 0.1);
    expect(seen.filter((e) => e.type === "tear")).toHaveLength(3);
    expect(notesOnWall(round)).toBe(2);
  });

  it("쿠션의 어디에 맞았나 → 튀는 쪽이 달라진다(겨눌 수 있다)", () => {
    const sideOf = (off: number) => {
      const round = startRound(1);
      wallOf(round, []);
      shoot(round, off, PADDLE_Y + 0.3, 0, -5);
      run(round, 0.12);
      return round.balls[0].vx;
    };
    expect(sideOf(-0.35)).toBeLessThan(-1);
    expect(Math.abs(sideOf(0))).toBeLessThan(0.1);
    expect(sideOf(0.35)).toBeGreaterThan(1);
    expect(sideOf(0.4)).toBeGreaterThan(sideOf(0.2));
  });

  it("쿠션 끝에 살짝 걸친 공 → 받아 준다(그림보다 넉넉하다)", () => {
    const round = startRound(1);
    wallOf(round, []);
    round.wideLeft = 0;
    const edge = PADDLE_WIDTH / 2 + BALL_RADIUS * 0.6;
    const ball = shoot(round, edge, PADDLE_Y + 0.3, 0, -5);
    round.wideLeft = 0;
    run(round, 0.12);
    expect(ball.vy).toBeGreaterThan(0);
  });

  it("거의 누워서 가는 공 → 벽에 튈 때 세워진다(옆으로만 오가지 않는다)", () => {
    const round = startRound(1);
    wallOf(round, []);
    const ball = shoot(round, 1.4, 5, 6, 0.05);
    run(round, 0.2);
    const speed = Math.hypot(ball.vx, ball.vy);
    expect(Math.abs(ball.vy) / speed).toBeGreaterThan(0.3);
  });

  it("처음 몇 초 → 쿠션이 넓다(첫 공은 놓치기 어렵다)", () => {
    const round = startRound(1);
    launch(round);
    expect(paddleWidth(round)).toBe(WIDE_WIDTH);
    wallOf(round, []);
    round.balls[0].vx = 0;
    run(round, EASY_SECONDS + 0.5);
    expect(paddleWidth(round)).toBe(PADDLE_WIDTH);
  });

  it("공의 빠르기 → 처음보다 나중이 빠르고, 끝없이 빨라지지는 않는다", () => {
    expect(speedAt(40)).toBeGreaterThan(speedAt(0));
    expect(speedAt(500)).toBe(speedAt(100));
  });

  it("한참 못 맞히면 → 공이 포스트잇 쪽으로 꺾여 결국 맞힌다(마지막 한 장)", () => {
    const round = startRound(1);
    round.pending = 0;
    round.torn = GOAL - 1;
    wallOf(round, [{ col: 7, row: 6 }]);
    launch(round);
    let seconds = 0;
    while (!round.isCleared && seconds < 40) {
      // 쿠션은 공만 따라간다 — 겨누지 않는 사람
      const low = round.balls[0];
      if (low) movePaddle(round, low.x);
      stepRound(round, FRAME);
      seconds += FRAME;
    }
    expect(round.isCleared).toBe(true);
    expect(seconds).toBeLessThan(20);
  });
});

describe("to-do round: 놓쳤을 때", () => {
  it("마지막 공을 놓친다 → 뗀 것 가운데 세 장이 다시 붙고 새 공이 온다", () => {
    const round = startRound(1);
    round.torn = 10;
    round.time = 20;
    wallOf(round, [{ col: 0, row: 6 }]);
    shoot(round, 1.5, 1, 0, -5);
    movePaddle(round, -1.4);
    const seen = run(round, 0.3);
    expect(seen.filter((e) => e.type === "stick" && e.why === "redo")).toHaveLength(REDO);
    expect(round.torn).toBe(10 - REDO);
    expect(round.misses).toBe(1);
    expect(round.balls).toHaveLength(1);
    expect(round.balls[0].isHeld).toBe(true);
  });

  it("놓친 뒤 → 손대지 않아도 곧 다시 쏘아진다", () => {
    const round = startRound(1);
    wallOf(round, [{ col: 0, row: 6 }]);
    shoot(round, 1.5, 1, 0, -5);
    movePaddle(round, -1.4);
    const seen = run(round, 1.5);
    expect(seen.filter((e) => e.type === "launch")).toHaveLength(1);
    expect(round.balls[0].vy).not.toBe(0);
  });

  it("아직 한 장도 못 뗐는데 놓친다 → 다시 붙을 것이 없으니 그냥 넘어간다", () => {
    const round = startRound(1);
    shoot(round, 1.5, 1, 0, -5);
    movePaddle(round, -1.4);
    const seen = run(round, 0.3);
    expect(seen.some((e) => e.type === "stick" && e.why === "redo")).toBe(false);
    expect(round.torn).toBe(0);
    expect(notesLeft(round)).toBe(GOAL);
  });

  it("한 장만 뗐는데 놓친다 → 한 장만 다시 붙는다", () => {
    const round = startRound(1);
    round.torn = 1;
    shoot(round, 1.5, 1, 0, -5);
    movePaddle(round, -1.4);
    run(round, 0.3);
    expect(round.torn).toBe(0);
  });

  it("공이 여럿일 때 하나를 놓친다 → 놓친 것이 아니다", () => {
    const round = startRound(1);
    round.torn = 10;
    wallOf(round, []);
    shoot(round, 1.5, 1, 0, -5);
    round.balls.push({ id: 99, x: 0, y: 5, vx: 0, vy: 5, isHeld: false });
    movePaddle(round, -1.4);
    run(round, 0.3);
    expect(round.misses).toBe(0);
    expect(round.torn).toBe(10);
  });

  it("판이 길어지면 → 다시 붙는 장수가 준다(봐준다)", () => {
    const round = startRound(1);
    round.torn = 10;
    round.time = 80;
    wallOf(round, [{ col: 0, row: 6 }]);
    shoot(round, 1.5, 1, 0, -5);
    movePaddle(round, -1.4);
    run(round, 0.3);
    expect(round.torn).toBe(9);
  });

  it("아주 오래 걸리면 → 포스트잇이 제풀에 떨어져 판이 끝난다(2분 안)", () => {
    const round = startRound(3);
    launch(round);
    // 아무것도 하지 않는 사람
    const seen = run(round, 125);
    expect(round.isCleared).toBe(true);
    expect(seen.filter((e) => e.type === "clear")).toHaveLength(1);
  });
});

describe("to-do round: 깨기", () => {
  it("마지막 한 장을 뗀다 → 깼다고 한 번만 알린다", () => {
    const round = nearlyDone();
    shoot(round, 0.22, 3.5, 0, 5);
    const seen = run(round, 3);
    expect(round.isCleared).toBe(true);
    expect(seen.filter((e) => e.type === "clear")).toHaveLength(1);
  });

  it("우수수로 마지막 여러 장이 한꺼번에 → 그래도 한 번만 깬다", () => {
    const round = nearlyDone();
    round.torn = GOAL - 3;
    wallOf(round, [
      { col: 4, row: 0, kind: "burst" },
      { col: 3, row: 0 },
      { col: 5, row: 0 },
    ]);
    shoot(round, 0.22, 3.5, 0, 5);
    const seen = run(round, 1);
    expect(seen.filter((e) => e.type === "clear")).toHaveLength(1);
    expect(round.torn).toBe(GOAL);
  });

  it("깬 프레임 → 그 걸음에서 멈춘다(같은 프레임에 공을 놓쳐 되돌아가지 않는다)", () => {
    const round = nearlyDone();
    shoot(round, 0.22, 3.72, 0, 5);
    round.balls.push({ id: 99, x: 1.5, y: 0.16, vx: 0, vy: -5, isHeld: false });
    movePaddle(round, -1.4);
    const seen = stepRound(round, 0.05);
    const last = seen[seen.length - 1];
    expect(last.type).toBe("clear");
    expect(round.torn).toBe(GOAL);
    expect(round.misses).toBe(0);
  });

  it("깬 뒤 공이 다 떨어져도 → 다시 붙지 않고 뗀 수도 그대로다", () => {
    const round = nearlyDone();
    shoot(round, 0.22, 3.5, 0, 5);
    movePaddle(round, -1.4);
    const seen = run(round, 6);
    expect(seen.some((e) => e.type === "stick")).toBe(false);
    expect(round.torn).toBe(GOAL);
    expect(round.misses).toBe(0);
  });

  it("벽을 다 비워도 붙을 것이 남았으면 → 아직 깬 것이 아니다", () => {
    const round = startRound(1);
    launch(round);
    wallOf(round, []);
    round.torn = START_NOTES;
    run(round, 1);
    expect(round.isCleared).toBe(false);
    expect(notesLeft(round)).toBe(GOAL - START_NOTES);
  });

  it("계속 놀기 → 벽에 끝없이 붙고, 놓쳐도 뗀 수는 줄지 않는다", () => {
    const round = nearlyDone();
    shoot(round, 0.22, 3.5, 0, 5);
    movePaddle(round, -1.4);
    run(round, 6);
    freeRound(round);
    const before = round.everTorn,
      seen = run(round, 12);
    expect(seen.filter((e) => e.type === "stick").length).toBeGreaterThan(10);
    expect(seen.some((e) => e.type === "clear")).toBe(false);
    expect(round.balls.length).toBeGreaterThan(0);
    expect(round.misses).toBeGreaterThan(0);
    expect(round.everTorn).toBeGreaterThanOrEqual(before);
  });

  it("새 판을 다시 열면 → 앞 판의 것이 남아 있지 않다", () => {
    const first = nearlyDone();
    shoot(first, 0.22, 3.5, 0, 5);
    run(first, 2);
    const again = startRound(5);
    expect(notesLeft(again)).toBe(GOAL);
    expect(notesOnWall(again)).toBe(START_NOTES);
    expect(again.misses).toBe(0);
    expect(again.time).toBe(0);
  });
});

describe("to-do round: 한 판의 길이", () => {
  const timesOf = (who: typeof MACHINE, games: number) => {
    const times: number[] = [];
    for (let seed = 1; seed <= games; seed += 1) {
      const played = play(startRound(seed * 7919), who, seed);
      expect(played.isCleared).toBe(true);
      times.push(played.seconds);
    }
    return times.sort((a, b) => a - b);
  };

  it("틀리지 않는 기계도 → 30초 안에는 못 깬다(마지막 포스트잇이 40초에 붙는다)", () => {
    const times = timesOf(MACHINE, 60);
    expect(times[0]).toBeGreaterThan(LAST_BATCH_AT);
    expect(LAST_BATCH_AT).toBeGreaterThan(30);
  });

  it("쿠션을 마구 흔드는 사람도 → 30초 안에는 못 깬다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const round = startRound(seed);
      launch(round);
      let state = seed;
      while (!round.isCleared && round.time < 30) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        movePaddle(round, (state / 4294967296 - 0.5) * HALF_WIDTH * 2);
        stepRound(round, FRAME);
      }
      expect(round.isCleared).toBe(false);
    }
  });

  it("보통 사람 → 대개 45초에서 100초 사이에 깬다", () => {
    const times = timesOf(CASUAL, 60),
      median = times[30];
    expect(median).toBeGreaterThan(48);
    expect(median).toBeLessThan(90);
    expect(times[59]).toBeLessThan(120);
  });

  it("잘하는 사람 → 보통 사람보다 눈에 띄게 빨리 깬다", () => {
    const skilled = timesOf(SKILLED, 60)[30],
      casual = timesOf(CASUAL, 60)[30];
    expect(skilled).toBeLessThan(casual * 0.85);
  });

  it("서툰 사람도 → 2분 안에는 깬다", () => {
    const times = timesOf(CLUMSY, 40);
    expect(times[39]).toBeLessThan(120);
  });
});

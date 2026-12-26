import { describe, expect, it } from "vitest";

import type { Note } from "./board";
import type { Round, RoundEvent } from "./round";
import { freeRound, launch, movePaddle, notesOnWall, startRound, stepRound } from "./round";
import { COLS, GOAL, HALF_WIDTH, HOLD_UNTIL, LOW_WALL, TWIN_SECONDS, START_NOTES } from "./rules";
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

describe("to-do round: 붙는 때", () => {
  it("벽이 넉넉하면 → 때가 되어야 더 붙는다", () => {
    const round = startRound(1);
    launch(round);
    const seen = run(round, 2);
    expect(notesOnWall(round)).toBeGreaterThan(LOW_WALL);
    expect(seen.some((e) => e.type === "stick" && e.why === "batch")).toBe(false);
  });

  it("벽이 비어 가면 → 때를 기다리지 않고 더 붙는다", () => {
    const round = startRound(1);
    launch(round);
    wallOf(round, [{ col: 0, row: 6 }]);
    round.torn = START_NOTES - 1;
    round.time = 12;
    round.nextBatchAt = 30;
    const seen = run(round, 0.5);
    expect(seen.filter((e) => e.type === "stick").length).toBeGreaterThanOrEqual(2);
  });

  it("벽이 비어도 너무 이르면 → 아직 안 붙는다(빨리 붙는 데도 한도가 있다)", () => {
    const round = startRound(1);
    launch(round);
    wallOf(round, [{ col: 0, row: 6 }]);
    round.torn = START_NOTES - 1;
    round.time = 5;
    round.nextBatchAt = 30;
    const seen = run(round, 0.5);
    expect(seen.some((e) => e.type === "stick")).toBe(false);
  });

  it("갈라져 나온 공 → 얼마 뒤 사라지고 처음 공은 남는다", () => {
    const round = startRound(1);
    wallOf(round, [
      { col: 4, row: 0, kind: "multi" },
      { col: 0, row: 6 },
    ]);
    const first = shoot(round, 0.22, 3.5, 0, 5);
    run(round, 0.15);
    const twins = round.balls.filter((ball) => ball !== first);
    expect(twins).toHaveLength(2);
    for (const twin of twins) {
      expect(twin.left).toBeGreaterThan(TWIN_SECONDS - 1);
      twin.left = 0.01;
    }
    const seen = run(round, 0.1);
    expect(seen.filter((e) => e.type === "fade")).toHaveLength(2);
    expect(round.balls).toEqual([first]);
    expect(round.misses).toBe(0);
  });

  it("계속 놀 때 벽이 휑하면 → 금방 다시 찬다", () => {
    const round = nearlyDone();
    shoot(round, 0.22, 3.5, 0, 5);
    run(round, 1);
    freeRound(round);
    movePaddle(round, -1.4);
    run(round, 4);
    expect(notesOnWall(round)).toBeGreaterThanOrEqual(12);
  });
});

/** 여러 판을 통째로 돌리는 테스트의 제한 시간(ms) — 전체 묶음과 같이 돌면 느려진다 */
const SLOW = 30000;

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

  it(
    "틀리지 않는 기계도 → 31초 안에는 못 깬다",
    () => {
      const times = timesOf(MACHINE, 80);
      expect(times[0]).toBeGreaterThan(HOLD_UNTIL);
      expect(HOLD_UNTIL).toBeGreaterThan(30);
    },
    SLOW,
  );

  it(
    "벽을 붙는 족족 비워도 → 마지막 묶음은 31초 전에 붙지 않는다",
    () => {
      const round = startRound(9);
      launch(round);
      while (round.time < HOLD_UNTIL - FRAME) {
        // 공도 없이 벽을 통째로 비우는 손
        round.torn += notesOnWall(round);
        round.cells.fill(null);
        movePaddle(round, round.balls[0]?.x ?? 0);
        stepRound(round, FRAME);
        expect(round.pending).toBeGreaterThan(0);
      }
      run(round, 1);
      expect(round.pending).toBe(0);
    },
    SLOW,
  );

  it(
    "쿠션을 마구 흔드는 사람도 → 30초 안에는 못 깬다",
    () => {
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
    },
    SLOW,
  );

  it(
    "보통 사람 → 대개 45초에서 100초 사이에 깬다",
    () => {
      const times = timesOf(CASUAL, 60),
        median = times[30];
      expect(median).toBeGreaterThan(48);
      expect(median).toBeLessThan(90);
      expect(times[59]).toBeLessThan(120);
    },
    SLOW,
  );

  it(
    "잘하는 사람 → 보통 사람보다 눈에 띄게 빨리 깬다",
    () => {
      const skilled = timesOf(SKILLED, 60)[30],
        casual = timesOf(CASUAL, 60)[30];
      expect(skilled).toBeLessThan(casual * 0.8);
    },
    SLOW,
  );

  it(
    "서툰 사람도 → 2분 안에는 깬다",
    () => {
      const times = timesOf(CLUMSY, 40);
      expect(times[39]).toBeLessThan(120);
    },
    SLOW,
  );
});

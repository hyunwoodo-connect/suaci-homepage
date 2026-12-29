import { describe, expect, it } from "vitest";

import { ballCell, ballSpot, kick, newBall, roll } from "./ball";
import { buildRoom, cellAt } from "./room";
import { BALL_SPEED, KICK_SPEED } from "./rules";

const room = buildRoom(0, false);
const NONE: ReadonlySet<number> = new Set();
const CELL_MS = 1000 / BALL_SPEED;

describe("공", () => {
  it("곧게 구른다: 한 칸 갈 시간이 지나면 다음 칸에 있다", () => {
    const ball = newBall(cellAt(4, 7), "right");
    roll(ball, room, NONE, CELL_MS + 1);
    expect(ballCell(ball)).toBe(cellAt(5, 7));
  });

  it("칸 사이에 있으면 가까운 쪽 칸을 차지한다", () => {
    const ball = newBall(cellAt(4, 7), "right");
    roll(ball, room, NONE, CELL_MS * 0.6);
    expect([ballCell(ball), ballSpot(ball).x > 4.5]).toEqual([cellAt(5, 7), true]);
  });

  it("벽에 막히면 되돌아온다", () => {
    const ball = newBall(cellAt(8, 7), "right");
    roll(ball, room, NONE, CELL_MS + 1);
    expect([ball.dir, ballCell(ball)]).toEqual(["left", cellAt(7, 7)]);
  });

  it("양말에도 막힌다 — 앞뒤가 다 막힌 구석에서는 제자리에 선다", () => {
    const ball = newBall(cellAt(4, 7), "right");
    const socks = new Set([cellAt(5, 7), cellAt(3, 7)]);
    roll(ball, room, socks, 5000);
    expect(ballCell(ball)).toBe(cellAt(4, 7));
  });

  it("차이면 그쪽으로 빠르게 가다가, 잦아들어 제 빠르기로 돌아온다", () => {
    const ball = newBall(cellAt(4, 7), "right");
    kick(ball, "up");
    expect([ball.dir, ball.speed]).toEqual(["up", KICK_SPEED]);
    roll(ball, room, NONE, 2000);
    expect(ball.speed).toBe(BALL_SPEED);
  });
});

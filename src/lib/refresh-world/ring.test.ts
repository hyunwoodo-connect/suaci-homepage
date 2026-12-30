import { describe, expect, it, vi } from "vitest";

import { GameRing } from "./ring";

/** 타일 n 개짜리 고리와, 다 돌 때까지 흘리는 시간 */
function setup(count: number) {
  const games = Array.from({ length: count }, () => ({ picture: null, isDone: false }));
  const onFront = vi.fn();
  const ring = new GameRing(games, onFront);
  const settle = () => {
    for (let i = 0; i < 240; i++) ring.update(1 / 60, 0);
  };
  return { ring, settle, onFront };
}

describe("GameRing", () => {
  it("돌리지 않고 톡 눌러 부르면 → 손을 떼는 알림이 뒤따라와도 그 타일이 앞에 온다", () => {
    const { ring, settle } = setup(22);
    ring.call(3);
    ring.release(0);
    settle();
    expect(ring.front).toBe(3);
  });

  it("도는 중에 다른 타일을 부르면 → 마지막에 부른 타일이 앞에 온다", () => {
    const { ring, settle } = setup(22);
    ring.go(1);
    ring.call(4);
    settle();
    expect(ring.front).toBe(4);
  });

  it("뒤쪽 타일을 부르면 → 가까운 쪽으로 돌아 앞에 온다", () => {
    const { ring, settle, onFront } = setup(22);
    ring.call(20);
    settle();
    expect([ring.front, onFront.mock.calls.length]).toEqual([20, 2]);
  });

  it("게임이 몇 개뿐이면 → 끝을 넘겨 밀어도 마지막 타일에서 선다", () => {
    const { ring, settle } = setup(3);
    ring.turn(-9);
    ring.release(0);
    settle();
    expect(ring.front).toBe(2);
  });
});

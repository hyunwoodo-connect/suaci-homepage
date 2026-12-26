import { describe, expect, it } from "vitest";

import { dirOfKey, movePress, startPress } from "./swipe";

describe("swipe", () => {
  it("22px 을 넘기는 순간 그쪽으로 민 것이다 — 손을 떼기 전에", () => {
    const press = startPress(100, 100);
    expect(movePress(press, 110, 101)).toBeNull();
    expect(movePress(press, 124, 103)).toBe("right");
  });

  it("네 쪽을 모두 읽는다", () => {
    expect(movePress(startPress(0, 0), -30, 4)).toBe("left");
    expect(movePress(startPress(0, 0), 3, -30)).toBe("up");
    expect(movePress(startPress(0, 0), -5, 30)).toBe("down");
  });

  it("한 번 닿아 한 번만 민다", () => {
    const press = startPress(0, 0);
    movePress(press, 40, 0);
    expect(movePress(press, 40, 90)).toBeNull();
    expect(press.hasSwiped).toBe(true);
  });

  it("비스듬한 손짓은 한쪽이 또렷해질 때까지 기다린다", () => {
    const press = startPress(0, 0);
    expect(movePress(press, 24, 23)).toBeNull();
    expect(press.hasSwiped).toBe(false);
    expect(movePress(press, 60, 30)).toBe("right");
  });

  it("화살표와 WASD 가 미는 쪽이다", () => {
    expect(dirOfKey("ArrowUp")).toBe("up");
    expect(dirOfKey("KeyA")).toBe("left");
    expect(dirOfKey("Space")).toBeUndefined();
  });
});

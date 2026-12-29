import { describe, expect, it } from "vitest";

import { dirOfKey, moveSwipe, startSwipe } from "./swipe";

describe("손짓", () => {
  it("조금 움직인 것은 손떨림이다", () => {
    const swipe = startSwipe(100, 100);
    expect(moveSwipe(swipe, 110, 104)).toBeNull();
  });

  it("18px 넘게 간 쪽으로 바로 한 번 — 손을 떼기를 기다리지 않는다", () => {
    expect(moveSwipe(startSwipe(100, 100), 120, 104)).toBe("right");
    expect(moveSwipe(startSwipe(100, 100), 96, 70)).toBe("up");
    expect(moveSwipe(startSwipe(100, 100), 70, 100)).toBe("left");
    expect(moveSwipe(startSwipe(100, 100), 100, 130)).toBe("down");
  });

  it("떼지 않고 꺾으면 또 한 번", () => {
    const swipe = startSwipe(100, 100);
    expect(moveSwipe(swipe, 130, 100)).toBe("right");
    expect(moveSwipe(swipe, 132, 70)).toBe("up");
  });

  it("같은 쪽으로 길게 끌어도 한 번이다(마구 길게 끌어 여러 번 미는 것이 안 된다)", () => {
    const swipe = startSwipe(100, 100);
    expect(moveSwipe(swipe, 130, 100)).toBe("right");
    for (let x = 140; x < 600; x += 10) expect(moveSwipe(swipe, x, 100)).toBeNull();
  });

  it("끌던 거리는 쌓이지 않는다: 오른쪽으로 길게 끈 뒤 살짝 위로 흔들린 것은 꺾은 것이 아니다", () => {
    const swipe = startSwipe(100, 100);
    moveSwipe(swipe, 130, 100);
    moveSwipe(swipe, 300, 92);
    expect(moveSwipe(swipe, 310, 84)).toBeNull();
  });

  it("화살표·WASD 키도 같은 쪽", () => {
    expect(dirOfKey("ArrowUp")).toBe("up");
    expect(dirOfKey("KeyA")).toBe("left");
    expect(dirOfKey("Space")).toBeUndefined();
  });
});

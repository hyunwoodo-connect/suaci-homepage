import { describe, expect, it } from "vitest";

import { FAR_REACH, HAND, NEAR_REACH, fullSwipe, launch, swipeOf, throwOf } from "./flick";
import type { FlightEvent } from "./flight";
import { stepBall } from "./flight";

function reachOf(power: number, yaw = 0) {
  const ball = launch({ yaw, power }),
    seen: FlightEvent[] = [];
  // 테두리 높이(0.52m)로 내려올 때의 자리
  while (!(ball.vy < 0 && ball.y <= 0.52)) stepBall(ball, null, 0, seen);
  return { x: ball.x, far: HAND.z - ball.z, time: ball.time };
}

describe("throwOf", () => {
  it("그냥 누르기만 하면 → 던지지 않는다", () => {
    expect(throwOf({ right: 3, up: 8 }, 250)).toBeNull();
  });

  it("아래로 밀면 → 던지지 않는다", () => {
    expect(throwOf({ right: 0, up: -120 }, 250)).toBeNull();
  });

  it("곧게 위로 밀면 → 곧게, 길수록 세게", () => {
    const short = throwOf({ right: 0, up: 80 }, 250),
      long = throwOf({ right: 0, up: 200 }, 250);
    expect(short?.yaw).toBe(0);
    expect(long?.power ?? 0).toBeGreaterThan(short?.power ?? 1);
  });

  it("끝까지 넘겨 밀어도 → 세기는 1 을 넘지 않는다", () => {
    expect(throwOf({ right: 0, up: 900 }, 250)?.power).toBe(1);
  });

  it("오른쪽으로 기울여 밀면 → 오른쪽으로, 기운 것보다 덜", () => {
    const tilted = throwOf({ right: 100, up: 100 }, 250);
    expect(tilted?.yaw ?? 0).toBeGreaterThan(0.2);
    expect(tilted?.yaw ?? 1).toBeLessThan(Math.PI / 4);
  });

  it("같은 손짓이면 → 같은 던지기(빠르기는 보지 않는다)", () => {
    expect(throwOf({ right: 31, up: 144 }, 250)).toEqual(throwOf({ right: 31, up: 144 }, 250));
  });

  it("손이 3px 떨려도 → 떨어지는 자리는 한 뼘도 안 달라진다", () => {
    const a = throwOf({ right: 20, up: 150 }, 250),
      b = throwOf({ right: 23, up: 153 }, 250);
    if (!a || !b) throw new Error("던지기가 아니다");
    const first = reachOf(a.power, a.yaw),
      second = reachOf(b.power, b.yaw);
    expect(Math.hypot(first.x - second.x, first.far - second.far)).toBeLessThan(0.12);
  });
});

describe("swipeOf", () => {
  it("던지기를 손짓으로 바꿨다가 되돌리면 → 같은 던지기", () => {
    const swipe = swipeOf({ yaw: 0.12, power: 0.6 }, 250),
      back = throwOf(swipe, 250);
    expect(back?.yaw).toBeCloseTo(0.12, 5);
    expect(back?.power).toBeCloseTo(0.6, 5);
  });
});

describe("launch", () => {
  it("세기는 닿는 거리에 곧게 비례한다", () => {
    const near = reachOf(0).far,
      middle = reachOf(0.5).far,
      far = reachOf(1).far;
    expect(near).toBeGreaterThan(NEAR_REACH - 0.3);
    expect(far).toBeLessThan(FAR_REACH + 1);
    expect(middle - near).toBeCloseTo(far - middle, 0);
  });

  it("오른쪽 각이면 → 오른쪽에 떨어진다", () => {
    expect(reachOf(0.5, 0.2).x).toBeGreaterThan(0.5);
  });
});

describe("fullSwipe", () => {
  it("폰 세로에서는 엄지가 닿는 길이", () => {
    expect(fullSwipe(390, 844)).toBeCloseTo(241.8, 0);
  });

  it("작은 폰(360×640)은 → 높이의 3분의 1 남짓까지 쓴다(손짓이 짧으면 조금만 떨려도 빗나간다)", () => {
    expect(fullSwipe(360, 640)).toBeCloseTo(217.6, 1);
  });

  it("큰 화면은 → 그대로다", () => {
    expect(fullSwipe(1280, 800)).toBeCloseTo(240, 1);
    expect(fullSwipe(390, 760)).toBeCloseTo(228, 1);
  });

  it("아주 낮은 화면에서도 너무 짧아지지 않는다", () => {
    expect(fullSwipe(844, 390)).toBeCloseTo(175.5, 1);
  });
});

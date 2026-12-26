import { describe, expect, it } from "vitest";

import { launch } from "./flick";
import type { Ball, FlightEvent, Target } from "./flight";
import { BIN_HEIGHT, RIM_RADIUS, WALL_Z, createBall, stepBall } from "./flight";

const bin = (x: number, z: number, isBlocked = false): Target => ({
  x,
  z,
  floor: 0,
  isBlocked,
  wide: 1,
});

function fly(ball: Ball, target: Target | null, wind = 0): FlightEvent[] {
  const seen: FlightEvent[] = [];
  for (let i = 0; i < 2000 && ball.state !== "in" && ball.state !== "rest"; i += 1)
    stepBall(ball, target, wind, seen);
  return seen;
}

function dropAt(x: number, z: number): Ball {
  const ball = createBall(x, BIN_HEIGHT + 1, z);
  ball.vy = -1;
  return ball;
}

describe("stepBall", () => {
  it("통 한가운데로 떨어지면 → 골", () => {
    const ball = dropAt(0, -4);
    expect(fly(ball, bin(0, -4))).toContain("goal");
    expect(ball.state).toBe("in");
  });

  it("테두리 바로 안쪽으로 떨어지면 → 테두리를 맞고 들어간다(봐주기)", () => {
    const ball = dropAt(RIM_RADIUS - 0.04, -4);
    const seen = fly(ball, bin(0, -4));
    expect(seen).toContain("rim");
    expect(seen).toContain("goal");
  });

  it("테두리 바깥으로 떨어지면 → 튕겨 나가 바닥에 닿고 골이 아니다", () => {
    const ball = dropAt(RIM_RADIUS + 0.04, -4);
    const seen = fly(ball, bin(0, -4));
    expect(seen).toContain("rim");
    expect(seen).not.toContain("goal");
    expect(seen).toContain("floor");
  });

  it("통에서 멀리 떨어지면 → 바닥, 스친 거리는 기록된다", () => {
    const ball = dropAt(0.8, -4);
    const seen = fly(ball, bin(0, -4));
    expect(seen).toEqual(["floor"]);
    expect(ball.passedAt).toBeCloseTo(0.8, 1);
  });

  it("바닥에 닿은 뭉치는 통에 굴러 들어가도 골이 아니다", () => {
    const ball = createBall(0, 0.09, -3);
    ball.state = "down";
    ball.vz = -3;
    expect(fly(ball, bin(0, -4))).not.toContain("goal");
  });

  it("고양이가 들어앉아 있으면 → 한가운데로 떨어져도 튕겨 나온다", () => {
    const ball = dropAt(0.05, -4);
    const seen = fly(ball, bin(0, -4, true));
    expect(seen).toContain("cat");
    expect(seen).not.toContain("goal");
  });

  it("뒷벽에 맞으면 → 튀어나온다", () => {
    const ball = createBall(0, 1.5, WALL_Z + 0.5);
    ball.vz = -4;
    expect(fly(ball, null)).toContain("wall");
    expect(ball.z).toBeGreaterThan(WALL_Z);
  });

  it("오른쪽 바람이면 → 오른쪽에 떨어진다, 셀수록 더", () => {
    const land = (wind: number) => {
      const ball = launch({ yaw: 0, power: 0.5 });
      fly(ball, null, wind);
      return ball.x;
    };
    expect(land(0)).toBeCloseTo(0, 5);
    expect(land(0.6)).toBeGreaterThan(0.3);
    expect(land(1.2)).toBeGreaterThan(land(0.6) * 1.8);
    expect(land(-0.6)).toBeCloseTo(-land(0.6), 5);
  });

  it("같은 던지기, 같은 바람이면 → 늘 같은 자리", () => {
    const a = launch({ yaw: 0.1, power: 0.6 }),
      b = launch({ yaw: 0.1, power: 0.6 });
    fly(a, bin(0.3, -5), 0.7);
    fly(b, bin(0.3, -5), 0.7);
    expect(a).toEqual(b);
  });
});

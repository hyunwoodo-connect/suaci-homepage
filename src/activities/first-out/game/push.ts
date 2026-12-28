import type { Ground } from "./rules";
import { BACK_SPEED, BUDGE, KICK, POWER_MIN } from "./rules";

// 미는 힘과 굴러가는 차 — 그림 없이 숫자만. 앞(출구 쪽)이 +, 뒤(아바타 쪽)가 -

/** 굴러가는 것: 자리(m)와 빠르기(m/초) */
export interface Rolling {
  s: number;
  v: number;
}

/**
 * 그 세기(0..1)로 밀면 그 무게의 차가 얻는 빠르기. 꿈쩍도 안 하면 0.
 * 빠르기는 세기의 제곱근이다 — 굴러가는 거리가 손짓의 길이에 비례해야 손이 거리를 가늠한다
 */
export function kickOf(power: number, mass: number): number {
  const clamped = clampPower(power),
    gained = (Math.sqrt(clamped) * KICK) / mass;
  return gained < BUDGE ? 0 : gained;
}

/** 손짓의 세기를 쓸 수 있는 범위로 */
export function clampPower(power: number): number {
  const raised = Math.max(POWER_MIN, power);
  return Math.min(1, raised);
}

/** 한 걸음(dt 초) 굴린다: 앞으로 가는 차는 마찰과 오르막이 세우고, 오르막에 선 차는 도로 굴러 내려온다 */
export function roll(car: Rolling, ground: Ground, dt: number) {
  if (car.v > 0) {
    const slowed = car.v - (ground.grip + ground.slope) * dt;
    car.v = Math.max(0, slowed);
  } else if (car.v < -BACK_SPEED || ground.slope === 0) {
    // 튕겨 나온 차는 마찰로 느려진다(오르막에서는 굴러 내려오는 빠르기까지만)
    const floor = ground.slope === 0 ? 0 : -BACK_SPEED,
      slowed = car.v + ground.grip * dt;
    car.v = Math.min(floor, slowed);
  } else {
    const faster = car.v - ground.slope * dt;
    car.v = Math.max(-BACK_SPEED, faster);
  }
  car.s += car.v * dt;
}

/** 그 빠르기로 민 차가 설 때까지 가는 거리 */
export function reachOf(speed: number, ground: Ground): number {
  return (speed * speed) / (2 * (ground.grip + ground.slope));
}

/** 그 거리를 가서 서려면 처음에 내야 하는 빠르기 */
export function speedFor(distance: number, ground: Ground): number {
  const doubled = 2 * (ground.grip + ground.slope) * distance;
  return Math.sqrt(doubled);
}

/** 선 차에 그 빠르기를 주는 손짓의 세기 */
export function powerOf(speed: number, mass: number): number {
  const ratio = (Math.max(0, speed) * mass) / KICK;
  return ratio * ratio;
}

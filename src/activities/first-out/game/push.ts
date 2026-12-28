import type { Ground } from "./rules";
import { BACK_SPEED, LIGHT_POWER, PICKUP, PULL_MOST, PUSH_MOST } from "./rules";

// 미는 손과 굴러가는 차 — 그림 없이 숫자만. 앞(출구 쪽, 화면 오른쪽)이 +, 뒤(아바타 쪽)가 -

/** 굴러가는 것: 자리(m)와 빠르기(m/초) */
export interface Rolling {
  s: number;
  v: number;
}

/** 차의 가벼움(0..1): 손가락의 빠르기에 이만큼을 곱한 만큼만 차가 따라온다 */
export function lightOf(mass: number): number {
  return 1 / Math.pow(mass, LIGHT_POWER);
}

/** 그 빠르기(m/초)로 끄는 손에 붙은 차가 내려는 빠르기: 무거우면 덜 따라오고, 아바타가 달리는 끝이 있다 */
export function paceOf(hand: number, mass: number): number {
  const wanted = hand * lightOf(mass),
    capped = Math.min(PUSH_MOST, wanted);
  return Math.max(-PULL_MOST, capped);
}

/**
 * 손이 붙은 차를 한 걸음(dt 초) 민다: 차는 손이 내려는 빠르기로 다가간다(더해지지 않는다 — 같은 손은 같은 빠르기).
 * 빨라질 때는 무게만큼 굼뜨고, 손이 느려지면 바닥이 세우는 만큼만 느려진다
 */
export function shove(car: Rolling, hand: number, mass: number, ground: Ground, dt: number) {
  const wanted = paceOf(hand, mass);
  if (wanted > car.v) {
    const quicker = car.v + (PICKUP / Math.sqrt(mass)) * dt;
    car.v = Math.min(wanted, quicker);
  } else {
    const slower = car.v - (ground.grip + ground.slope) * dt;
    car.v = Math.max(wanted, slower);
  }
  car.s += car.v * dt;
}

/** 손을 뗀 차를 한 걸음(dt 초) 굴린다: 앞으로 가는 차는 마찰과 오르막이 세우고, 오르막에 선 차는 도로 굴러 내려온다 */
export function roll(car: Rolling, ground: Ground, dt: number) {
  if (car.v > 0) {
    const slowed = car.v - (ground.grip + ground.slope) * dt;
    car.v = Math.max(0, slowed);
  } else if (ground.slope === 0) {
    const slowed = car.v + ground.grip * dt;
    car.v = Math.min(0, slowed);
  } else {
    const faster = car.v - ground.slope * dt;
    car.v = Math.max(-BACK_SPEED, faster);
  }
  car.s += car.v * dt;
}

/** 그 빠르기로 놓은 차가 설 때까지 더 가는 거리 — 바닥의 "여기까지" 표시가 이것이다 */
export function reachOf(speed: number, ground: Ground): number {
  const forward = Math.max(0, speed);
  return (forward * forward) / (2 * (ground.grip + ground.slope));
}

/** 그 거리를 더 가서 서려면 놓을 때 내야 하는 빠르기 */
export function speedFor(distance: number, ground: Ground): number {
  const doubled = 2 * (ground.grip + ground.slope) * Math.max(0, distance);
  return Math.sqrt(doubled);
}

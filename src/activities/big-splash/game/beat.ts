import { smooth, unit } from "@/lib/game-kit/maths";

// 몸짓과 물이 같이 쓰는 시간의 셈: 언제 시작해 얼마 동안 바뀌나

/** start 초부터 long 초에 걸쳐 0 에서 1 로 부드럽게 간다 */
export function ramp(since: number, start: number, long: number): number {
  const share = (since - start) / long;
  return smooth(share);
}

/** 0 에서 솟았다가 0 으로 돌아온다. share 0.5 에서 1 */
export function hump(share: number): number {
  const turn = unit(share) * Math.PI;
  return Math.sin(turn);
}

/** 1초에 rate 만큼 줄어 0 에서 멈춘다 */
export function fade(value: number, rate: number, dt: number): number {
  const left = value - dt * rate;
  return Math.max(0, left);
}

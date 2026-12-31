import type * as THREE from "three";

import type { Dir, Spot } from "./course";

// 바닥의 두 축(↗·↖)과 3D 세계 사이. ↗ 는 +x, ↖ 는 -z 이고 카메라는 -x+z 쪽에서 내려다본다

/** 바닥의 자리를 세계의 자리로 */
export function place(spot: Spot, y: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(spot[0], y, -spot[1]);
}

/** 그쪽을 보는 카트의 돌림(모델은 +z 를 본다) */
export const YAWS: Record<Dir, number> = { 0: Math.PI / 2, 1: Math.PI };

/** 카메라를 보는 돌림 */
export const FACING = -Math.PI / 4;

/** 카트의 코가 가는 쪽으로 도는 빠르기: 달릴 때 · 박은 뒤 */
export const TURNING = { ride: 10, crash: 7 } as const;

/** dt 초 동안 빠르기 rate 로 따라가는 몫(0~1) */
export function follow(rate: number, dt: number): number {
  const drop = -rate * dt;
  return 1 - Math.exp(drop);
}

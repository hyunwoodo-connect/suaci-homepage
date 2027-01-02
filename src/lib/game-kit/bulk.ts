import * as THREE from "three";

import type { Actor } from "./actor";

/** 기본 머리의 크기(m): 머리뼈에서 꼭대기까지 · 폭의 반 */
const USUAL_ABOVE = 0.47,
  USUAL_HALF = 0.34;

/** 머리에 쓴 것이 기본 머리보다 위로·옆으로 더 나온 만큼(m) — 카메라가 큰 모자와 머리까지 담을 때 쓴다.
 * 자세를 잡기 전(선 자세)에 부른다 */
export function headBulk(actor: Actor): { above: number; beside: number } {
  const head = actor.rig?.B.Head;
  if (!head) return { above: 0, beside: 0 };
  actor.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(head),
    at = new THREE.Vector3();
  head.getWorldPosition(at);
  const above = box.max.y - at.y - USUAL_ABOVE,
    beside = (box.max.x - box.min.x) / 2 - USUAL_HALF;
  return { above: Math.max(0, above), beside: Math.max(0, beside) };
}

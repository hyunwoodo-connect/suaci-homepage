import type { Dir } from "./room";

// 손짓 읽기: 손을 떼기를 기다리지 않고, 손가락이 조금(18px) 움직인 순간 바로 그쪽으로 민 것으로 친다.
// 떼지 않고 꺾으면 또 한 번 — 한 손짓으로 "오른쪽, 위"가 이어진다. 같은 쪽으로 길게 끌어도 한 번이다(벽 앞에서 두 번 박지 않게)

/** 한 번으로 치는 움직임(px) */
const STEP = 18;

/** 닿아 있는 손가락 하나 */
export interface Swipe {
  /** 여기서부터 잰다 */
  x: number;
  y: number;
  last: Dir | null;
}

/** 손가락이 닿았다 */
export function startSwipe(x: number, y: number): Swipe {
  return { x, y, last: null };
}

/** 손가락이 움직였다 → 이번에 민 쪽(없으면 null) */
export function moveSwipe(swipe: Swipe, x: number, y: number): Dir | null {
  const dx = x - swipe.x,
    dy = y - swipe.y;
  const isSideways = Math.abs(dx) > Math.abs(dy);
  const reach = isSideways ? Math.abs(dx) : Math.abs(dy);
  if (reach < STEP) return null;
  const sideways: Dir = dx > 0 ? "right" : "left",
    upright: Dir = dy > 0 ? "down" : "up";
  const dir = isSideways ? sideways : upright;
  // 어느 쪽이든 여기서부터 다시 잰다 — 같은 쪽으로 계속 끌던 거리가 쌓여 나중에 꺾은 것으로 읽히지 않게
  swipe.x = x;
  swipe.y = y;
  if (dir === swipe.last) return null;
  swipe.last = dir;
  return dir;
}

const KEY_DIRS: Readonly<Record<string, Dir>> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
};

/** 키보드의 그 키가 미는 쪽(없으면 undefined) */
export function dirOfKey(code: string): Dir | undefined {
  return KEY_DIRS[code];
}

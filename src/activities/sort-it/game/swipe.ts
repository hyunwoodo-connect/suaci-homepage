import type { Dir } from "./items";

// 손짓 읽기: 손을 떼기를 기다리지 않고, 닿은 손가락이 22px 움직인 순간 그쪽으로 민 것으로 친다.
// 한 번 닿아 한 번만 민다 — 크게 휘두른 손이 다음 물건까지 버리지 않게

/** 민 것으로 치는 움직임(px) */
const REACH = 22;
/** 가로와 세로가 비슷하면 더 움직일 때까지 기다린다 — 비스듬한 손짓을 엉뚱한 쪽으로 읽지 않게 */
const CLEAR = 1.25;

/** 닿아 있는 손가락 하나 */
export interface Press {
  x: number;
  y: number;
  /** 이미 밀었다 — 떼어도 톡 누른 것이 아니다 */
  hasSwiped: boolean;
}

/** 손가락이 닿았다 */
export function startPress(x: number, y: number): Press {
  return { x, y, hasSwiped: false };
}

/** 손가락이 움직였다 → 이번에 민 쪽(없으면 null) */
export function movePress(press: Press, x: number, y: number): Dir | null {
  if (press.hasSwiped) return null;
  const dx = x - press.x,
    dy = y - press.y,
    wide = Math.abs(dx),
    tall = Math.abs(dy);
  const reach = Math.max(wide, tall),
    slack = Math.min(wide, tall);
  if (reach < REACH || reach < slack * CLEAR) return null;
  press.hasSwiped = true;
  if (wide > tall) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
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

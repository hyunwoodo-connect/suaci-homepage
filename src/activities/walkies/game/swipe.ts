// 손짓 읽기: 손을 떼기를 기다리지 않고, 뻗은 손가락이 24px 움직인 순간 바로 한 번으로 친다.
// 떼지 않고 방향을 꺾으면 또 한 번 — 한 손짓으로 "오른쪽, 위"가 이어진다

/** 할 수 있는 것 */
export type Move = "left" | "right" | "up" | "down";

/** 한 번으로 치는 움직임(px) */
const STEP = 24;
/** 같은 쪽으로 또 한 번이 되려면(px) — 짧으면 크게 한 번 민 것이 두 칸이 된다 */
const REPEAT = 90;

/** 손가락 하나 */
export interface Swipe {
  /** 여기서부터 잰다 */
  x: number;
  y: number;
  last: Move | null;
}

/** 손가락이 닿았다 */
export function startSwipe(x: number, y: number): Swipe {
  return { x, y, last: null };
}

/** 손가락이 움직였다 → 이번에 한 것(없으면 null) */
export function moveSwipe(swipe: Swipe, x: number, y: number): Move | null {
  const dx = x - swipe.x,
    dy = y - swipe.y;
  const isSideways = Math.abs(dx) > Math.abs(dy);
  const reach = isSideways ? Math.abs(dx) : Math.abs(dy);
  if (reach < STEP) return null;
  const sideways: Move = dx > 0 ? "right" : "left",
    upright: Move = dy > 0 ? "down" : "up";
  const move = isSideways ? sideways : upright;
  if (move === swipe.last && reach < REPEAT) {
    // 가던 쪽과 엇갈린 흔들림은 버린다 — 쌓이면 나중에 꺾은 것으로 읽힌다
    if (isSideways) swipe.y = y;
    else swipe.x = x;
    return null;
  }
  swipe.x = x;
  swipe.y = y;
  swipe.last = move;
  return move;
}

const KEY_MOVES: Readonly<Record<string, Move>> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  Space: "up",
  ArrowDown: "down",
  KeyS: "down",
};

/** 키보드의 그 키가 하는 것(없으면 undefined) */
export function moveOfKey(code: string): Move | undefined {
  return KEY_MOVES[code];
}

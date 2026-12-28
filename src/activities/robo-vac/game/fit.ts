import type { Dir } from "./room";
import { COLS, ROWS, xOf, yOf } from "./room";

// 방의 칸 ↔ 3D 세계 ↔ 화면의 쪽. 칸 (x, y) 는 세계의 (x − 4, 0, y − 7) 이다(한 칸 = 1).
// 세운 폰은 충전대 쪽에서 소파 쪽을 본다(방의 위가 화면의 위). 눕힌 화면은 방을 옆에서 본다 — 세운 채로 넣으면 방이 절반으로 줄어든다

/** 칸의 가로 자리 → 세계의 x */
export function worldX(x: number): number {
  return x - (COLS - 1) / 2;
}

/** 칸의 세로 자리 → 세계의 z */
export function worldZ(y: number): number {
  return y - (ROWS - 1) / 2;
}

/** 칸 → 세계의 x */
export function cellX(cell: number): number {
  const x = xOf(cell);
  return worldX(x);
}

/** 칸 → 세계의 z */
export function cellZ(cell: number): number {
  const y = yOf(cell);
  return worldZ(y);
}

/** 시간에 따라 −1..1 을 오가는 흔들림(rate: 빠르기) */
export function sway(time: number, rate: number): number {
  const phase = time * rate;
  return Math.sin(phase);
}

/** 각을 −π..π 로 접는다(가까운 쪽으로 돌게) */
export function wrapAngle(angle: number): number {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  return Math.atan2(s, c);
}

/** 이 가로세로비의 화면은 방을 옆에서 보는가 */
export function isTurnedFor(width: number, height: number): boolean {
  return width > height;
}

const TO_ROOM: Readonly<Record<Dir, Dir>> = {
  up: "right",
  right: "down",
  down: "left",
  left: "up",
};
const TO_SCREEN: Readonly<Record<Dir, Dir>> = {
  right: "up",
  down: "right",
  left: "down",
  up: "left",
};

/** 화면에서 민 쪽 → 방의 쪽. 세운 방은 그대로 */
export function toRoom(dir: Dir, isTurned: boolean): Dir {
  return isTurned ? TO_ROOM[dir] : dir;
}

/** 방의 쪽 → 화면에서 보이는 쪽. 세운 방은 그대로 */
export function toScreen(dir: Dir, isTurned: boolean): Dir {
  return isTurned ? TO_SCREEN[dir] : dir;
}

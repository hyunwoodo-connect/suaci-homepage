import type { Dir } from "./room";
import { COLS, ROWS } from "./room";

// 방을 화면에 앉히는 자리. 위에는 틀의 단추·판이, 세운 폰의 아래에는 엄지가 밀 자리가 있다.
// 눕힌 화면에서는 방도 눕힌다(가로세로를 바꿔 그린다) — 세운 채로 넣으면 칸이 절반으로 줄어든다

/** 방이 화면에 놓인 자리(px) */
export interface Fit {
  /** 한 칸의 크기 */
  cell: number;
  left: number;
  top: number;
  width: number;
  height: number;
  /** 방을 눕혀 그렸는가(방의 세로가 화면의 가로) */
  isTurned: boolean;
}

/** 틀의 단추·판이 차지하는 위쪽(px) */
const HEAD = 68;
/** 세운 폰에서 엄지가 미는 아래쪽(px) — 손이 방을 가리지 않게 비운다 */
const THUMB = 100;
/** 눕힌 폰의 아래 여백과 옆 여백(px) */
const EDGE = 12;
/** 큰 화면에서도 칸은 이보다 커지지 않는다 */
const MAX_CELL = 52;
/** 방이 위로 붙지 않게 내리는 한도(px) */
const MAX_DROP = 24;

/** 가로 width·세로 height 화면에 방을 앉힌다 */
export function fitRoom(width: number, height: number): Fit {
  const isTurned = width > height,
    across = isTurned ? ROWS : COLS,
    down = isTurned ? COLS : ROWS,
    foot = isTurned ? EDGE : THUMB,
    roomWide = width - EDGE * 2,
    roomTall = height - HEAD - foot,
    byWide = roomWide / across,
    byTall = roomTall / down,
    loose = Math.min(byWide, byTall, MAX_CELL),
    whole = Math.floor(loose),
    cell = Math.max(8, whole);
  const wide = cell * across,
    tall = cell * down,
    spare = roomTall - tall,
    half = Math.max(0, spare) / 2,
    drop = Math.min(half, MAX_DROP),
    side = (width - wide) / 2,
    head = HEAD + drop;
  return {
    cell,
    left: Math.round(side),
    top: Math.round(head),
    width: wide,
    height: tall,
    isTurned,
  };
}

const TURNED: Readonly<Record<Dir, Dir>> = {
  up: "left",
  left: "up",
  down: "right",
  right: "down",
};

/** 눕힌 방에서 화면의 쪽 ↔ 방의 쪽(가로세로를 바꾼 것이라 두 방향이 같은 표다). 세운 방은 그대로 */
export function turned(dir: Dir, isTurned: boolean): Dir {
  return isTurned ? TURNED[dir] : dir;
}

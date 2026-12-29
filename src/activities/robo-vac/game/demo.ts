import type { Dir, Room } from "./room";
import { DIRS, isOpen, stepFrom } from "./room";

// 첫 화면의 시연(되풀이): 손 그림이 한쪽으로 쓱 밀면 청소기 앞에 그쪽 화살표가 뜨고 탄 사람이 그쪽으로 몸을 기울인다.
// 지금 서 있는 칸에서 열린 쪽만 돌아가며 보여 준다 — 따라 밀면 그대로 된다. 시간만 센다

/** 시연이 지금 어디까지 왔나 */
export interface Demo {
  /** 미는 쪽(방의 쪽)과 손이 민 정도(0..1) */
  pushed: Dir;
  slide: number;
  /** 이번에 손이 밀기 시작했다 */
  isPushing: boolean;
  /** 한 번 밀 때마다 처음과 끝에서 흐려지는 정도(0..1) */
  fade: number;
}

/** 한 번 미는 시간(초)과, 그 안에서 손이 움직이기 시작하는 때·움직이는 시간(초) */
const STROKE = 1.1,
  SLIDE_AT = 0.18,
  SLIDE = 0.42;

/** 시연의 time 초 때 모습 */
export function demoAt(room: Room, time: number): Demo {
  const open = DIRS.filter((dir) => isOpen(room, stepFrom(room.start, dir))),
    ways: readonly Dir[] = open.length > 0 ? open : ["right"],
    strokes = time / STROKE,
    turn = Math.floor(strokes),
    now = time - turn * STROKE,
    slid = (now - SLIDE_AT) / SLIDE,
    slide = clamp01(slid),
    coming = now / 0.15,
    leaving = (STROKE - now) / 0.25;
  return {
    pushed: ways[turn % ways.length],
    slide,
    isPushing: slide > 0 && slide < 0.5,
    fade: clamp01(coming) * clamp01(leaving),
  };
}

/* ─── 내부 ─────────────────────────── */

function clamp01(value: number): number {
  const floored = Math.max(0, value);
  return Math.min(1, floored);
}

import type { Point } from "./sky";
import { REACH, SKY_RADIUS } from "./sky";

// 별자리 단위 ↔ 화면(px). 하늘이 돌면 별자리 전체가 화면 가운데를 축으로 돈다

/** 지금 별자리가 화면의 어디에 얼마나 크게, 얼마나 돌아가 있나 */
export interface View {
  /** 가운데(px) */
  cx: number;
  cy: number;
  /** 별자리 단위 1 이 몇 px 인가 */
  unit: number;
  /** 돌아간 각(라디안) */
  angle: number;
}

/** 위(시계·나가기)와 아래(안내 한 줄)에 비워 두는 높이(px). 낮은 화면(눕힌 폰)은 덜 비운다 */
const TOP = 72,
  BOTTOM = 112,
  LOW_TOP = 60,
  LOW_BOTTOM = 12;
/** 이보다 낮으면 낮은 화면 */
const LOW_HEIGHT = 520;
/** 옆으로 비워 두는 너비(px) */
const SIDE = 14;

/** 화면 크기에 맞춰 별자리가 놓일 자리(돌지 않은 채) */
export function fitView(width: number, height: number): View {
  const isLow = height < LOW_HEIGHT,
    top = isLow ? LOW_TOP : TOP,
    bottom = isLow ? LOW_BOTTOM : BOTTOM;
  const room = height - top - bottom,
    half = width / 2 - SIDE,
    tall = room / 2,
    radius = Math.min(half, tall);
  // 가장 바깥 별도 손가락 닿는 원까지 화면에 든다
  const unit = radius / (SKY_RADIUS + REACH / 2);
  return { cx: width / 2, cy: top + room / 2, unit, angle: 0 };
}

/** 하늘이 돈 각(라디안): 도/초 × 별자리가 뜬 뒤 흐른 ms */
export function skyAngle(spin: number, sinceMs: number): number {
  return (spin * Math.PI * sinceMs) / 180000;
}

/** 화면의 점 → 별자리 단위 */
export function toSky(view: View, x: number, y: number): Point {
  const dx = (x - view.cx) / view.unit,
    dy = (y - view.cy) / view.unit,
    cos = Math.cos(-view.angle),
    sin = Math.sin(-view.angle);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

/** 별자리 단위 → 화면의 점 */
export function toScreen(view: View, point: Point): Point {
  const cos = Math.cos(view.angle),
    sin = Math.sin(view.angle);
  return {
    x: view.cx + (point.x * cos - point.y * sin) * view.unit,
    y: view.cy + (point.x * sin + point.y * cos) * view.unit,
  };
}

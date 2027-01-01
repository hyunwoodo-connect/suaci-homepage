import { smooth } from "@/lib/game-kit/maths";

// 다 모은 뒤의 내리기: 날던 빠르기 그대로 미끄러져 내려와 섬의 모래에 닿고, 조금 끌리다 선다. 손은 쓰지 않는다

/** 내려오는 시간과 모래 위를 끌리는 시간(초) */
export const GLIDE_SECONDS = 3,
  SKID_SECONDS = 0.7;
/** 모래에 닿을 때의 빠르기(m/초) */
const TOUCH_SPEED = 4;
/** 모래에 내려앉은 비행기의 높이(m) */
export const LAND_Y = 0.42;

/** 내리는 길 */
export interface Approach {
  x: number;
  y: number;
  speed: number;
  /** 비행기가 서는 자리(m) — 섬은 여기에 놓인다 */
  stopAt: number;
}

/** 내리는 길 위의 한 순간 */
export interface Descent {
  x: number;
  y: number;
  slope: number;
  /** 모래에 닿았다 */
  isDown: boolean;
  /** 다 섰다 */
  isStopped: boolean;
}

/** (x, y)에서 speed 로 날던 비행기가 내릴 길 */
export function planApproach(x: number, y: number, speed: number): Approach {
  const glide = ((speed + TOUCH_SPEED) / 2) * GLIDE_SECONDS,
    skid = (TOUCH_SPEED / 2) * SKID_SECONDS;
  return { x, y, speed, stopAt: x + glide + skid };
}

/** 내리기 시작한 지 t(초)의 비행기 */
export function descentAt(approach: Approach, t: number): Descent {
  const { x, y, speed } = approach;
  if (t < GLIDE_SECONDS) {
    // 고르게 느려지며 내려온다
    const slowing = (TOUCH_SPEED - speed) / GLIDE_SECONDS,
      gone = speed * t + (slowing * t * t) / 2,
      now = speed + slowing * t,
      part = t / GLIDE_SECONDS,
      height = y + (LAND_Y - y) * smooth(part),
      falling = ((LAND_Y - y) * 6 * part * (1 - part)) / GLIDE_SECONDS;
    return { x: x + gone, y: height, slope: falling / now, isDown: false, isStopped: false };
  }
  const glide = ((speed + TOUCH_SPEED) / 2) * GLIDE_SECONDS,
    onSand = t - GLIDE_SECONDS,
    since = Math.min(SKID_SECONDS, onSand),
    skid = TOUCH_SPEED * since - (TOUCH_SPEED * since * since) / (2 * SKID_SECONDS);
  return {
    x: x + glide + skid,
    y: LAND_Y,
    slope: 0,
    isDown: true,
    isStopped: since >= SKID_SECONDS,
  };
}

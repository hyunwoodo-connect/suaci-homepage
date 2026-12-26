import type { Ball, FlightEvent, Target } from "./flight";
import { GRAVITY, createBall, rimHeight, stepBall } from "./flight";

// 손짓 → 던지기(판정). 빠르기가 아니라 민 길이와 방향만 본다 — 같은 손짓이면 늘 같은 던지기가 되고,
// 손가락이 가는 동안 어디로 날아갈지 미리 그릴 수 있다

const noEvents: FlightEvent[] = [];

/** 손짓: 누른 자리에서 뗀 자리까지(px, up 은 위쪽이 +) */
export interface Swipe {
  right: number;
  up: number;
}

/** 던지기: 좌우 각(라디안, +가 오른쪽)과 세기(0..1) */
export interface Throw {
  yaw: number;
  power: number;
}

/** 손을 떠나는 자리(m) — 앉은 아바타의 오른손이 여기까지 온다 */
export const HAND = { x: 0, y: 1.28, z: -0.3 } as const;
/** 가장 약한 던지기와 가장 센 던지기가 닿는 거리(m) */
export const NEAR_REACH = 1.8,
  FAR_REACH = 6.5;
/** 이보다 짧게 민 것은 던지기가 아니다(px) — 그냥 누른 것 */
const DEAD_ZONE = 22;
/** 손짓의 기운 각이 던지는 각이 되는 비율 — 손이 조금 떨려도 크게 빗나가지 않게 줄인다 */
const YAW_GAIN = 0.5;
/** 던질 수 있는 가장 큰 좌우 각(라디안) */
export const YAW_LIMIT = 0.42;
/** 쏘아 올리는 각(라디안) */
const ELEVATION = 0.84;

/** 손짓을 던지기로. full: 가장 센 던지기가 되는 길이(px). 아래로 밀었거나 너무 짧으면 null */
export function throwOf({ right, up }: Swipe, full: number): Throw | null {
  const length = Math.hypot(right, up);
  if (up <= 0 || length < DEAD_ZONE) return null;
  const span = full - DEAD_ZONE,
    pushed = (length - DEAD_ZONE) / span,
    power = Math.min(1, pushed);
  const tilt = Math.atan2(right, up) * YAW_GAIN,
    held = Math.min(YAW_LIMIT, tilt),
    yaw = Math.max(-YAW_LIMIT, held);
  return { yaw, power };
}

/** 그 던지기가 되는 손짓(밀어 보라고 보여 주는 손이 이만큼 움직인다) */
export function swipeOf({ yaw, power }: Throw, full: number): Swipe {
  const length = DEAD_ZONE + power * (full - DEAD_ZONE),
    tilt = yaw / YAW_GAIN;
  return { right: Math.sin(tilt) * length, up: Math.cos(tilt) * length };
}

/** 그 던지기로 손을 떠난 뭉치. 세기는 닿는 거리에 곧게 비례한다(두 배 밀면 두 배쯤 멀리) */
export function launch({ yaw, power }: Throw): Ball {
  const reach = NEAR_REACH + (FAR_REACH - NEAR_REACH) * power;
  const steep = 2 * ELEVATION,
    spread = Math.sin(steep),
    energy = (reach * GRAVITY) / spread;
  const speed = Math.sqrt(energy),
    forward = speed * Math.cos(ELEVATION);
  const ball = createBall(HAND.x, HAND.y, HAND.z);
  ball.vx = forward * Math.sin(yaw);
  ball.vy = speed * Math.sin(ELEVATION);
  ball.vz = -forward * Math.cos(yaw);
  return ball;
}

/** 작은 폰에서 손짓이 이 길이(px)까지는 늘어난다(화면 높이의 0.34 안에서) */
const SMALL_SCREEN_SWIPE = 218;

/** 화면 크기에서 '가장 센 던지기'의 길이(px): 폰에서 엄지가 한 번에 밀 수 있는 만큼 */
export function fullSwipe(width: number, height: number): number {
  // 낮은 화면(작은 폰)은 높이를 조금 더 쓴다 — 큰 화면의 감은 그대로 두고, 짧은 손짓만 길어진다
  const third = height * 0.34,
    short = Math.min(third, SMALL_SCREEN_SWIPE),
    usual = height * 0.3,
    byHeight = Math.max(usual, short),
    byWidth = width * 0.62,
    fitted = Math.min(byHeight, byWidth, 270);
  // 누운 폰은 높이가 낮다 — 손짓이 너무 짧으면 조금만 떨려도 빗나가므로 높이의 절반 가까이 쓴다
  const half = height * 0.45,
    low = Math.min(half, 180);
  return Math.max(low, fitted);
}

/** 그 던지기가 테두리 높이(top, m)로 내려올 때까지 나는 시간(초) */
export function flightSeconds(input: Throw, wind: number, top: number): number {
  const ball = launch(input);
  for (let step = 0; step < 900; step += 1) {
    stepBall(ball, null, wind, noEvents);
    if (ball.vy < 0 && ball.y <= top) break;
  }
  return ball.time;
}

/** 그 바람에서 그 통에 들어가는 던지기(몇 번 고쳐 겨눈다) — 시연과 첫 장의 도움에 쓴다 */
export function idealThrow(target: Target, wind: number): Throw {
  const dx = target.x - HAND.x,
    dz = HAND.z - target.z,
    reach = Math.hypot(dx, dz),
    span = FAR_REACH - NEAR_REACH,
    top = rimHeight(target);
  let yaw = Math.atan2(dx, dz),
    power = (reach - NEAR_REACH) / span;
  for (let i = 0; i < 6; i += 1) {
    const ball = launch({ yaw, power });
    for (let step = 0; step < 900; step += 1) {
      stepBall(ball, null, wind, noEvents);
      if (ball.vy < 0 && ball.y <= top) break;
    }
    const right = ball.x - target.x,
      short = ball.z - target.z;
    yaw -= right / reach;
    power += short / span;
  }
  return { yaw, power };
}

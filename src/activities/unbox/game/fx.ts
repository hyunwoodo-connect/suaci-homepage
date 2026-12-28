import type { Point } from "./path";
import type { Tape } from "./tapes";

// 판정이 알린 일을 화면에 남기는 잠깐의 흔적: 방금 뜯긴 상자, 긁힌 자국, 흔들림, 새 상자가 놓이는 튐. 판정에는 닿지 않는다

/** 뜯긴 상자가 벌어져 사라지기까지(초) · 삐끗한 상자가 흔들리는 동안(초) · 새 상자가 튀어 놓이는 동안(초) */
export const BURST_SECONDS = 0.42,
  SHAKE_SECONDS = 0.22,
  POP_SECONDS = 0.16;

/** 한 상자에 남기는 긁힌 자국의 수 — 넘으면 오래된 것부터 지운다 */
const MAX_SCRATCHES = 12;

/** 방금 뜯긴 상자 */
export interface Burst {
  tape: Tape;
  /** 몇 번째 칸으로 물건이 날아가나 */
  slot: number;
  age: number;
}

/** 화면에 남은 흔적 */
export interface Fx {
  burst: Burst | null;
  /** 이 상자에 난 긁힌 자국(테이프 칸의 점) */
  scratches: Point[];
  /** 흔들림이 남은 시간(초) */
  shake: number;
  /** 새 상자가 놓이고 지난 시간(초) */
  pop: number;
  /** 아슬아슬함(0..1) — 가장자리를 스치면 1 로 뛰고 금방 가라앉는다 */
  close: number;
  /** 다 깬 뒤 뜯은 것들이 들썩이는 시간(초, 0 = 아직) */
  party: number;
}

/** 흔적 없는 처음 */
export function freshFx(): Fx {
  return { burst: null, scratches: [], shake: 0, pop: POP_SECONDS, close: 0, party: 0 };
}

/** 상자가 뜯겼다 */
export function burstOpen(fx: Fx, tape: Tape, slot: number) {
  fx.burst = { tape, slot, age: 0 };
  fx.scratches = [];
  fx.pop = 0;
  fx.close = 0;
}

/** 삐끗했다 */
export function scratch(fx: Fx, spot: Point, canShake: boolean) {
  fx.scratches.push(spot);
  if (fx.scratches.length > MAX_SCRATCHES) fx.scratches.shift();
  fx.shake = canShake ? SHAKE_SECONDS : 0;
  fx.close = 0;
}

/** 시간이 흐른다 */
export function stepFx(fx: Fx, dt: number) {
  const { burst } = fx;
  if (burst) {
    burst.age += dt;
    if (burst.age >= BURST_SECONDS) fx.burst = null;
  }
  const calmer = fx.close - dt * 5,
    still = fx.shake - dt;
  fx.shake = Math.max(0, still);
  fx.pop += dt;
  fx.close = Math.max(0, calmer);
  if (fx.party > 0) fx.party += dt;
}

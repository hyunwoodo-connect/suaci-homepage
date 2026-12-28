import type { Point } from "./path";
import type { Tape } from "./tapes";

// 판정이 알린 일을 화면에 남기는 잠깐의 흔적: 방금 뜯긴 상자, 긁힌 자국, 흔들림, 새 상자가 놓이는 튐,
// 삐끗한 뒤 "떼고 다시"를 알리는 깜빡임, 스티커를 건너뛴 자취, 손을 떼어 다시 붙는 토막. 판정에는 닿지 않는다

/** 뜯긴 상자가 벌어져 사라지기까지(초) · 삐끗한 상자가 흔들리는 동안(초) · 새 상자가 튀어 놓이는 동안(초) */
export const BURST_SECONDS = 0.42,
  SHAKE_SECONDS = 0.22,
  POP_SECONDS = 0.16;

/** 긁힌 자국이 또렷이 남는 동안(초) · 그 뒤 흐려져 사라지는 동안(초) */
export const SCRATCH_STAY = 1,
  SCRATCH_FADE = 0.8;
/** 스티커를 건너뛴 자취가 남는 동안(초) · 삐끗한 뒤 "떼고 다시 대라"는 손 그림을 보이는 동안(초) */
export const HOP_SECONDS = 0.4,
  HINT_SECONDS = 2.4;

/** 손을 떼어 다시 붙는 토막이 번쩍이며 줄어드는 동안(초) */
export const RESTICK_SECONDS = 0.3;

/** 다시 붙는 토막: 테이프의 from..to(길이)와 붙기 시작하고 지난 시간(초) */
export interface Restick {
  from: number;
  to: number;
  age: number;
}

/** 긁힌 자국 하나: 테이프 칸의 자리와 난 지 지난 시간(초) */
export interface Scratch {
  spot: Point;
  age: number;
}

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
  /** 이 상자에 난 긁힌 자국 — 잠깐 보이고 흐려진다 */
  scratches: Scratch[];
  /** 삐끗하고 지난 시간(초). 칼을 다시 쥐면 0 — 0 이 아닌 동안 돌아간 자리가 깜빡인다 */
  back: number;
  /** 스티커를 건너뛴 자취가 남은 시간(초) */
  hop: number;
  /** 손을 떼어 다시 붙고 있는 토막 */
  restick: Restick | null;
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
  return {
    burst: null,
    scratches: [],
    back: 0,
    hop: 0,
    restick: null,
    shake: 0,
    pop: POP_SECONDS,
    close: 0,
    party: 0,
  };
}

/** 상자가 뜯겼다 */
export function burstOpen(fx: Fx, tape: Tape, slot: number) {
  fx.burst = { tape, slot, age: 0 };
  fx.scratches = [];
  fx.back = 0;
  fx.hop = 0;
  fx.restick = null;
  fx.pop = 0;
  fx.close = 0;
}

/** 삐끗했다 */
export function scratch(fx: Fx, spot: Point, canShake: boolean) {
  fx.scratches.push({ spot, age: 0 });
  fx.back = 0.001;
  fx.shake = canShake ? SHAKE_SECONDS : 0;
  fx.close = 0;
}

/** 칼을 다시 쥐었다: 돌아간 자리의 깜빡임과 다시 붙던 토막을 끈다 */
export function regrip(fx: Fx) {
  fx.back = 0;
  fx.restick = null;
}

/** 스티커를 건너뛰었다 */
export function hopOver(fx: Fx) {
  fx.hop = HOP_SECONDS;
}

/** 손을 떼어 테이프의 from..to 가 다시 붙는다 */
export function stickBack(fx: Fx, from: number, to: number) {
  fx.restick = { from, to, age: 0 };
}

/** 다시 붙는 토막에서 아직 안 붙은 데의 끝(길이) — 떼었던 데에서 붙는 데로 줄어든다 */
export function restickEnd(restick: Restick): number {
  const spent = restick.age / RESTICK_SECONDS,
    ratio = Math.min(1, spent);
  return restick.to - (restick.to - restick.from) * ratio;
}

/** 긁힌 자국의 짙기(0..1): 잠깐 또렷하다가 흐려진다 */
export function scratchAlpha(age: number): number {
  const fading = (age - SCRATCH_STAY) / SCRATCH_FADE,
    gone = Math.max(0, fading),
    left = 1 - gone;
  return Math.max(0, left);
}

/** 시간이 흐른다 */
export function stepFx(fx: Fx, dt: number) {
  const { burst } = fx;
  if (burst) {
    burst.age += dt;
    if (burst.age >= BURST_SECONDS) fx.burst = null;
  }
  const { restick } = fx;
  if (restick) {
    restick.age += dt;
    if (restick.age >= RESTICK_SECONDS) fx.restick = null;
  }
  for (const mark of fx.scratches) mark.age += dt;
  fx.scratches = fx.scratches.filter((mark) => mark.age < SCRATCH_STAY + SCRATCH_FADE);
  if (fx.back > 0) fx.back += dt;
  const calmer = fx.close - dt * 5,
    still = fx.shake - dt,
    hopLeft = fx.hop - dt;
  fx.hop = Math.max(0, hopLeft);
  fx.shake = Math.max(0, still);
  fx.pop += dt;
  fx.close = Math.max(0, calmer);
  if (fx.party > 0) fx.party += dt;
}

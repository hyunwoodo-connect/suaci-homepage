import type { Note, NoteKind } from "./board";
import type { Ball } from "./bounce";

// 한 판의 상태와 거기서 일어나는 일의 모양. 판정(round)과 붙이기(supply)가 같이 쓴다

/** 떨어진 까닭: 공에 맞아서 · 옆의 것이 터져서 · 오래 붙어 있다 제풀에 */
export type TornBy = "ball" | "burst" | "tired";

/** 판에서 일어난 일 — 그리기와 소리가 듣는다 */
export type RoundEvent =
  | { type: "launch"; ball: Ball }
  | { type: "fade"; ball: Ball }
  | { type: "bounce"; ball: Ball; on: "cushion" | "wall" | "ceiling" }
  | { type: "dent"; note: Note }
  | { type: "tear"; note: Note; vx: number; vy: number; chain: number; by: TornBy }
  | { type: "stick"; note: Note; why: "batch" | "redo" }
  | { type: "split"; ball: Ball }
  | { type: "wide" }
  | { type: "narrow" }
  | { type: "drop"; ball: Ball; isLast: boolean }
  | { type: "serve"; ball: Ball }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  /** goal: 목표 장수를 떼면 깬다 · free: 깬 뒤 끝없이 */
  mode: "goal" | "free";
  /** 첫 공을 쏜 뒤로 흐른 시간 */
  time: number;
  isLive: boolean;
  isCleared: boolean;
  /** 칸마다 붙은 포스트잇(row * COLS + col) */
  cells: (Note | null)[];
  balls: Ball[];
  paddleX: number;
  /** 쿠션이 넓어져 있을 남은 시간 */
  wideLeft: number;
  /** 뗀 장수(놓치면 줄어든다)와 아직 벽에 붙지 않은 장수 */
  torn: number;
  pending: number;
  nextBatchAt: number;
  lastBatchAt: number;
  /** 쿠션을 안 움직인 시간 */
  idle: number;
  /** 제풀에 떨어질 다음 때 */
  nextTiredAt: number;
  /** 새 공을 쏘기까지(공이 없을 때만) */
  serveLeft: number;
  /** 마지막으로 맞힌 뒤 흐른 시간 */
  stale: number;
  /** 이어서 뗀 수와 그것이 끊기기까지 */
  chain: number;
  chainLeft: number;
  bestChain: number;
  misses: number;
  /** 안 놓치고 쿠션으로 받은 수 — 공의 빠르기가 여기서 나온다 */
  rally: number;
  /** 지금 공이 나온 뒤로: 쿠션을 움직였나, 몇 장 뗐나 */
  hasMoved: boolean;
  servedTorn: number;
  /** 되돌아간 것과 상관없이 떼어 낸 모든 장수 */
  everTorn: number;
  deck: NoteKind[];
  seed: number;
  nextId: number;
  events: RoundEvent[];
}

/** 판마다 같은 씨앗이면 같은 차례로 나오는 0..1 */
export function random(round: Round): number {
  round.seed = (round.seed + 0x6d2b79f5) >>> 0;
  let t = round.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

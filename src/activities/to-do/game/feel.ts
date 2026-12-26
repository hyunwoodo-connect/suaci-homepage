import * as THREE from "three";

import { cellX, cellY } from "./board";
import type { Note } from "./board";
import type { Ball } from "./bounce";
import { PAPER, PLAIN_PAPERS } from "./palette";
import { startRound } from "./round";
import type { Round } from "./round";
import { HALF_WIDTH } from "./rules";

// 손맛에 쓰는 작은 계산들: 소리의 높낮이, 떨림, 눈길이 갈 곳

/** 이어 뗄 때마다 오르는 음(반음) — 펜타토닉이라 어디서 멈춰도 어울린다 */
const SCALE: readonly number[] = [0, 2, 4, 7, 9, 12, 14, 16];
/** 이만큼 이어 뗄 때마다 한 음 오른다 — 흔한 사슬(스무 장쯤)의 끝에서야 가장 높은 음에 닿는다 */
const NOTES_PER_STEP = 3;

/** base 에서 조금씩 다른 값 — 같은 소리가 두 번 똑같이 나지 않게 */
export function about(base: number, spread: number): number {
  return base + Math.random() * spread;
}

/** chain 장째 이어 뗄 때 종이 소리의 빠르기: 이을수록 음이 오른다 */
export function chainRate(chain: number): number {
  const steps = (chain - 1) / NOTES_PER_STEP,
    step = Math.floor(steps),
    low = Math.max(0, step),
    top = SCALE.length - 1,
    note = Math.min(top, low);
  return 2 ** (SCALE[note] / 12) * about(0.96, 0.08);
}

/** 폰의 짧은 떨림(되는 기기에서만) */
export function buzz(ms: number) {
  if (typeof navigator.vibrate === "function") navigator.vibrate(ms);
}

/** 조각과 고리에 쓸 종이 색 */
export function paperOf(note: Note): string {
  return note.kind === "plain" ? PLAIN_PAPERS[0] : PAPER[note.kind];
}

/** 눈으로 쫓을 공: 가장 낮은 것의 x. 공이 없으면 null */
export function watchedX(round: Round): number | null {
  let low: Ball | null = null;
  for (const ball of round.balls) if (!low || ball.y < low.y) low = ball;
  if (!low) return null;
  return THREE.MathUtils.clamp(low.x, -HALF_WIDTH, HALF_WIDTH);
}

/** 마지막 한 장이 붙어 있는 자리 */
export function lastSpot(round: Round): { x: number; y: number } | null {
  const note = round.cells.find((cell) => cell !== null);
  return note ? { x: cellX(note.col), y: cellY(note.row) } : null;
}

/** 새 판(판마다 다른 씨앗) */
export function newRound(): Round {
  const any = Math.random() * 0x7fffffff,
    seed = Math.floor(any);
  return startRound(seed);
}

/** left 에서 dt 를 뺀다(0 밑으로는 안 간다) */
export function countDown(left: number, dt: number): number {
  const rest = left - dt;
  return Math.max(0, rest);
}

// 스쿠퍼의 움직임: 어느 높이에서 어떻게 왔다 갔다 하나. 처음에는 고르게, 올라갈수록 진자·멈칫·빠르게가 섞인다

import { shuffled } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

/** 스쿠퍼가 가운데에서 가장 멀리 가는 거리(m) */
export const REACH = 1;

/** 움직임의 모양: 고르게 왕복 · 진자 · 다섯 자리에서 멈칫 */
export type SwingKind = "slide" | "swing" | "stutter";

/** 스쿱 하나를 들고 오가는 법 */
export interface Swing {
  kind: SwingKind;
  /** 갔다가 돌아오는 시간(초) */
  period: number;
  /** 떨어지는 데 걸리는 시간(초) — 우주에서는 둥실 내려온다 */
  fall: number;
  /** 가운데에서 가장 멀리 가는 거리(m). 없으면 REACH */
  reach?: number;
}

/** 한 판의 움직임: 몇 스쿱째부터 무엇인가 */
export type SwingPlan = readonly { from: number; swing: Swing }[];

/** 첫 스쿱은 콘 위에서만 오간다 — 언제 놓아도 얹힌다. 둘째·셋째도 좁게 오가며 배운다 */
const FIRST_REACH = 0.36;

/** 몇 스쿱째부터 어떻게 움직이나(뒤에 적은 것이 이긴다) */
const PLAN: SwingPlan = [
  { from: 0, swing: { kind: "slide", period: 3, fall: 0.34, reach: FIRST_REACH } },
  { from: 1, swing: { kind: "slide", period: 3, fall: 0.34, reach: 0.5 } },
  { from: 2, swing: { kind: "slide", period: 3, fall: 0.34, reach: 0.65 } },
  { from: 3, swing: { kind: "slide", period: 2.3, fall: 0.34 } },
  { from: 6, swing: { kind: "swing", period: 2.2, fall: 0.34 } },
  { from: 9, swing: { kind: "slide", period: 1.95, fall: 0.34 } },
  { from: 11, swing: { kind: "stutter", period: 2.4, fall: 0.34 } },
  { from: 14, swing: { kind: "swing", period: 1.9, fall: 0.34 } },
  { from: 17, swing: { kind: "swing", period: 2.2, fall: 0.56 } },
];
/** 목표 뒤(끝없이)에 돌아가며 나오는 움직임 */
const ENDLESS: readonly Swing[] = [
  { kind: "swing", period: 2.4, fall: 0.5 },
  { kind: "stutter", period: 3, fall: 0.5 },
  { kind: "slide", period: 2.1, fall: 0.5 },
];
/** 늘 같은 앞의 움직임 수(배우는 스쿱들) */
const LESSONS = 3;
/** 멈칫하며 가는 걸음 수(끝에서 끝까지) */
const STRIDES = 4;
/** 같은 움직임이 이어지는 스쿱 수(끝없이) */
const ENDLESS_RUN = 3;

/** 이번 판의 움직임: 배우는 셋 뒤로는 차례가 판마다 섞인다. 마지막(우주)은 제자리다 */
export function drawPlan(rng: Rng): SwingPlan {
  const lessons = PLAN.slice(0, LESSONS),
    middle = PLAN.slice(LESSONS, -1),
    last = PLAN.slice(-1),
    swings = shuffled(middle, rng).map(({ swing }) => swing);
  const mixed = middle.map(({ from }, i) => ({ from, swing: swings[i] }));
  return [...lessons, ...mixed, ...last];
}

/** count 개를 쌓은 다음 스쿱의 움직임 */
export function swingAt(count: number, goal: number, plan: SwingPlan = PLAN): Swing {
  if (count >= goal) {
    const runs = (count - goal) / ENDLESS_RUN;
    const turn = Math.floor(runs);
    return ENDLESS[turn % ENDLESS.length];
  }
  let picked = plan[0].swing;
  for (const { from, swing } of plan) if (count >= from) picked = swing;
  return picked;
}

/** 끝(side 쪽)에서 떠난 지 seconds 가 지난 스쿠퍼의 자리(m) */
export function swingX(swing: Swing, side: number, seconds: number): number {
  const turn = (seconds / swing.period) % 1;
  const angle = turn * Math.PI * 2;
  const reach = side * (swing.reach ?? REACH);
  if (swing.kind === "swing") return reach * Math.cos(angle);
  // 1(이쪽 끝) → -1(저쪽 끝) → 1
  const fold = turn * 2 - 1;
  const across = Math.abs(fold) * 2 - 1;
  if (swing.kind === "slide") return reach * across;
  return reach * stutter(across);
}

/* ─── 내부 ─────────────────────────── */

// 끝에서 끝까지를 네 걸음으로: 걸음 사이에서 멈칫하고 걸음은 빠르다. 짝수 걸음이라 가운데에서도 선다
function stutter(across: number): number {
  const steps = ((across + 1) / 2) * STRIDES,
    stride = Math.floor(steps),
    last = STRIDES - 1,
    whole = Math.min(last, stride),
    part = steps - whole;
  const rush = (part - 0.25) / 0.5,
    begun = Math.max(0, rush),
    rushed = Math.min(1, begun);
  const eased = rushed * rushed * (3 - 2 * rushed);
  return ((whole + eased) / STRIDES) * 2 - 1;
}

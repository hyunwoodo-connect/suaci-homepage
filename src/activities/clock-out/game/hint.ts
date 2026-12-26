import type { Round } from "./round";
import { stepRound } from "./round";

// 손 그림이 무엇을 보여 줄까: 지금 누르고 있을 때인가, 손을 뗄 때인가. 판정(round)만 보고 정한다.
// 그림대로만 하면 들키지 않아야 한다 — 그래서 "누르기"는 지금부터(조금 늦게 눌러도) 계속 걸어 다음 쉴 틈까지 들키지 않고 닿을 때만 권한다

/** 손이 할 일: 누르고 있기 · 떼기 */
export type Advice = "press" | "release";

/** 손 그림 하나: 할 일과, 또렷하게 보일까(지금 손이 그와 다르게 하고 있다) */
export interface Cue {
  advice: Advice;
  isLoud: boolean;
}

/** 앞을 내다보는 걸음(초)과 가장 멀리 보는 시간(초) */
const STEP = 1 / 30,
  FORESIGHT = 4;
/** 그림을 보고 손이 따라오기까지(초) — 이만큼 늦게 눌러도 괜찮아야 누르라고 한다 */
const REACTION = 0.4;
/** 토막을 지나 이만큼(m) 더 가면 쉴 틈이다 */
const PAST = 0.1;
/** 보는 토막이 이만큼(m) 안으로 다가오면 그 토막을 다 건널 수 있는지 따진다 — 손이 늦게 따라와도 걸어 들어가지 않게 */
const NEAR = 1.2;

/** 지금 손이 할 일 */
export function adviceOf(round: Round): Advice {
  if (round.isBalking || round.mustRelease || round.mode !== "play") return "release";
  const isSafe = canReach(round, 0) && canReach(round, REACTION);
  return isSafe ? "press" : "release";
}

/**
 * 손 그림을 보일까. isLearning: 아직 조작을 배우는 중(첫 판의 5층) — 그동안은 늘 보인다.
 * 그 밖에는 손을 떼야 걷는데 누르고만 있을 때(들킨 뒤·멈춰 선 뒤)에만 나온다
 */
export function cueOf(round: Round, isHeld: boolean, isLearning: boolean): Cue | null {
  if (round.mode === "arrived") return null;
  const isStuck = isHeld && (round.mustRelease || round.isBalking);
  if (isStuck) return { advice: "release", isLoud: true };
  if (!isLearning || round.mode === "caught") return null;
  const advice = adviceOf(round);
  return { advice, isLoud: (advice === "press") !== isHeld };
}

/* ─── 내부 ─────────────────────────── */

// delay 초 뒤부터 누르고만 있으면, 들키지도 멈춰 서지도 않고 다음 쉴 틈(또는 엘리베이터)에 닿나
function canReach(round: Round, delay: number): boolean {
  const next = round.gazes.find((gaze) => gaze.to > round.s);
  if (!next) return true;
  // 토막이 아직 멀면 그 앞까지는 그냥 걸어도 된다
  if (round.s < next.from - NEAR) return true;
  const goal = next.to + PAST;
  const trial: Round = { ...round, catches: [...round.catches], mustRelease: false };
  for (let t = 0; t < FORESIGHT; t += STEP) {
    const events = stepRound(trial, t >= delay, STEP);
    const isStopped = events.some((event) => event.type === "caught" || event.type === "balk");
    if (isStopped) return false;
    if (trial.s >= goal || trial.mode === "arrived") return true;
  }
  return false;
}

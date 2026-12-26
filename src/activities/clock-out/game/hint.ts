import type { Round } from "./round";

// 손 그림이 무엇을 보여 줄까: 지금 누르고 있을 때인가, 손을 뗄 때인가. 판정(round)만 보고 정한다

/** 손이 할 일: 누르고 있기 · 떼기 */
export type Advice = "press" | "release";

/** 이만큼(m) 앞의 토막까지 살핀다 — 걸어서 0.4초 남짓한 거리 */
const AHEAD = 1.1;

/** 지금 손이 할 일 */
export function adviceOf(round: Round): Advice {
  if (round.isBalking || round.mustRelease || round.mode === "caught") return "release";
  const reach = round.s + AHEAD;
  const isWatched = round.gazes.some(
    (gaze) => gaze.state !== "rest" && reach >= gaze.from && round.s <= gaze.to,
  );
  return isWatched ? "release" : "press";
}

/** 손 그림 하나: 할 일과, 또렷하게 보일까(지금 손이 그와 다르게 하고 있다) */
export interface Cue {
  advice: Advice;
  isLoud: boolean;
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

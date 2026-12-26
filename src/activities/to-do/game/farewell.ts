/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  /** 뗀 장수(목표) */
  torn: number;
  /** 공을 놓친 수 */
  misses: number;
  /** 한 번에 이어서 뗀 가장 큰 수 */
  bestChain: number;
  seconds: number;
}

/** 이만큼 이어 떼면 자랑할 만하다 */
const LONG_CHAIN = 28;
/** 이보다 많이 놓쳤으면 그 얘기를 한다 */
const MANY_MISSES = 5;
/** 이보다 빨리 깼으면 빠른 것이다(초) */
const QUICK = 45;

/** 끝 화면의 큰 글 — 한 건 없고 뗀 것뿐이지만 */
export const PUNCHLINE = "한 걸로 치자";

/** 끝 화면의 한 줄: 이 판에서 가장 이야깃거리가 되는 것 하나 */
export function recapLine({ torn, misses, bestChain, seconds }: Recap): string {
  if (misses === 0) return `한 번도 안 놓치고 ${torn}장 뗐으니`;
  if (bestChain >= LONG_CHAIN) return `한 번에 ${bestChain}장 우수수 뗐으니`;
  if (misses >= MANY_MISSES) return `${misses}번 놓쳤지만 어쨌든 다 뗐으니`;
  if (seconds < QUICK) return `${Math.round(seconds)}초 만에 다 뗐으니`;
  return `포스트잇 ${torn}장 다 뗐으니`;
}

/** 끝 화면의 셋째 줄: 걸린 시간과 내 최고(이 판 전의 것)와의 비교 */
export function recordLine(seconds: number, best: number | null): string {
  const mine = `${seconds.toFixed(1)}초`;
  if (best === null) return `${mine} · 첫 기록`;
  const gap = best - seconds,
    ahead = gap.toFixed(1);
  if (seconds < best) return `${mine} · 내 최고보다 ${ahead}초 빨랐다`;
  if (seconds === best) return `${mine} · 내 최고와 같다`;
  return `${mine} · 내 최고 ${best.toFixed(1)}초`;
}

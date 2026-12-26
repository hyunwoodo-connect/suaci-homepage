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

/** 끝 화면 한 줄의 끝말 — 한 건 없고 뗀 것뿐이지만 */
export const PUNCHLINE = "한 걸로 치자";

/** 끝 화면 한 줄의 앞말: 이 판에서 가장 이야깃거리가 되는 것 하나(뒤에 PUNCHLINE 이 붙는다) */
export function recapLine({ torn, misses, bestChain, seconds }: Recap): string {
  if (misses === 0) return `한 번도 안 놓치고 ${torn}장 뗐으니`;
  if (bestChain >= LONG_CHAIN) return `한 번에 ${bestChain}장 우수수 뗐으니`;
  if (misses >= MANY_MISSES) return `${misses}번 놓쳤지만 어쨌든 다 뗐으니`;
  if (seconds < QUICK) return `${Math.round(seconds)}초 만에 다 뗐으니`;
  return `포스트잇 ${torn}장 다 뗐으니`;
}
